"""Owner-provisioned vendor applications, sealed per organization and deployment binding."""
import base64
import json
import os
import subprocess


def windows_protect(data, *, decrypt=False):
    # The PowerShell script is constant. The payload travels only over the child's stdin/stdout.
    operation="Unprotect" if decrypt else "Protect"
    script=(
        "$ErrorActionPreference='Stop'; Add-Type -AssemblyName System.Security; "
        "$b=[Convert]::FromBase64String([Console]::In.ReadToEnd()); "
        f"$v=[Security.Cryptography.ProtectedData]::{operation}($b,$null,"
        "[Security.Cryptography.DataProtectionScope]::CurrentUser); "
        "[Console]::Write([Convert]::ToBase64String($v))"
    )
    exe=os.path.join(os.environ["SystemRoot"],"System32","WindowsPowerShell","v1.0","powershell.exe")
    result=subprocess.run([exe,"-NoProfile","-NonInteractive","-Command",script],
        input=base64.b64encode(data),stdout=subprocess.PIPE,stderr=subprocess.DEVNULL,
        check=True,timeout=12,creationflags=subprocess.CREATE_NO_WINDOW)
    return base64.b64decode(result.stdout,validate=True)


class SourceAppStore:
    def __init__(self,room,binding,cipher):
        self.room,self.binding,self.cipher=room,binding,cipher
        self.loaded={}
        with room.db() as db:
            db.execute("""CREATE TABLE IF NOT EXISTS source_application (
                org TEXT, binding TEXT, provider TEXT, wrapping TEXT NOT NULL, payload BLOB NOT NULL,
                PRIMARY KEY(org,binding,provider))""")

    def key(self,provider):
        return self.room.org,self.binding,provider

    def read(self,provider):
        with self.room.db() as db:
            row=db.execute("SELECT wrapping,payload FROM source_application WHERE org=? AND binding=? AND provider=?",
                           self.key(provider)).fetchone()
        if not row:return None
        mode,blob=row
        raw=self.cipher.decrypt(blob) if mode=="deployment" else windows_protect(blob,decrypt=True)
        data=json.loads(raw)
        if data["identity"]!=list(self.key(provider)):raise ValueError("application binding mismatch")
        self.loaded[provider]=blob
        return data

    def save(self,provider,fields,grant_key):
        from cryptography.fernet import Fernet
        key=self.key(provider)
        data=dict(identity=key,fields=fields,grant_key=grant_key or Fernet.generate_key().decode("ascii"))
        raw=json.dumps(data).encode()
        mode="deployment" if self.cipher else "windows"
        blob=self.cipher.encrypt(raw) if self.cipher else windows_protect(raw)
        with self.room.db() as db:
            db.execute("BEGIN IMMEDIATE")
            previous=db.execute("SELECT payload FROM source_application WHERE org=? AND binding=? AND provider=?",key).fetchone()
            if (previous[0] if previous else None)!=self.loaded.get(provider):
                raise ValueError("application changed in another session")
            db.execute("INSERT OR REPLACE INTO source_application VALUES(?,?,?,?,?)",(*key,mode,blob))
        self.loaded[provider]=blob
        return data
