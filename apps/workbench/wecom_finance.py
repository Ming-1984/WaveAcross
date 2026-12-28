"""Enterprise-owned WeCom Finance C SDK v4. All source calls stay on the worker."""
import base64
import ctypes as c
from http.client import HTTPSConnection
import json
import os
from pathlib import Path
from urllib.parse import urlencode


class FinanceError(RuntimeError):
    """Safe to log. Never include a provider body, credential or private key."""


def api(path, params, body=None):
    conn = HTTPSConnection("qyapi.weixin.qq.com", timeout=15)
    try:
        conn.request("POST" if body is not None else "GET",
                     "/cgi-bin/" + path + "?" + urlencode(params),
                     json.dumps(body).encode() if body is not None else None,
                     {"Content-Type": "application/json"})
        response = conn.getresponse()
        if response.status != 200:
            raise FinanceError(f"WeCom HTTP {response.status}")
        result = json.loads(response.read())
        if result.get("errcode") != 0:
            raise FinanceError("WeCom rejected authorization or scope")
        return result
    finally:
        conn.close()


class FinanceClient:
    def __init__(self, corp, env=os.environ):
        self.corp = corp
        self.secret = env["OM_WECOM_ARCHIVE_SECRET"]
        self.key_dir = Path(env["OM_WECOM_ARCHIVE_KEYS"])
        self.token = None
        sdk_path = Path(env["OM_WECOM_ARCHIVE_SDK_V4"]).resolve(strict=True)
        self.lib = c.CDLL(str(sdk_path))
        ptr, buf = c.c_void_p, c.c_char_p
        signatures = {
            "NewSdk": (ptr, []), "DestroySdk": (None, [ptr]),
            "Init": (c.c_int, [ptr, buf, buf, buf]),
            "NewSlice": (ptr, []), "FreeSlice": (None, [ptr]),
            "GetContentFromSlice": (ptr, [ptr]), "GetSliceLen": (c.c_int, [ptr]),
            "GetChatData": (c.c_int, [ptr, c.c_uint64, c.c_uint, buf, buf, c.c_int, ptr]),
            "DecryptData": (c.c_int, [buf, buf, ptr]),
        }
        for name, (returns, args) in signatures.items():
            func = getattr(self.lib, name)
            func.restype, func.argtypes = returns, args
        self.sdk = self.lib.NewSdk()
        if not self.sdk:
            raise FinanceError("Finance SDK allocation failed")
        if self.lib.Init(self.sdk, corp.encode(), self.secret.encode(), b""):
            self.close()
            raise FinanceError("Finance SDK initialization failed")

    def close(self):
        if self.sdk:
            self.lib.DestroySdk(self.sdk)
            self.sdk = None

    def internal_members(self, room):
        if not self.token:
            self.token = api("gettoken", {"corpid": self.corp, "corpsecret": self.secret})["access_token"]
        result = api("msgaudit/groupchat/get", {"access_token":self.token}, {"roomid":room})
        ids = {member["memberid"] for member in result["members"]}
        if not ids or not all(isinstance(user, str) and user for user in ids):
            raise FinanceError("Cannot establish internal room membership")
        return ids

    def _read(self, function, *args):
        handle = self.lib.NewSlice()
        if not handle:
            raise FinanceError("Finance SDK allocation failed")
        try:
            code = function(*args, handle)
            if code:
                raise FinanceError(f"Finance SDK error {code}")
            size = self.lib.GetSliceLen(handle)
            data = self.lib.GetContentFromSlice(handle)
            if not data or size <= 0:
                raise FinanceError("Missing SDK response")
            return json.loads(c.string_at(data, size).rstrip(b"\0"))
        finally:
            self.lib.FreeSlice(handle)

    def page(self, cursor):
        result = self._read(self.lib.GetChatData, self.sdk, cursor, 1000, b"", b"", 15)
        if result.get("errcode") != 0 or not isinstance(result.get("chatdata"), list):
            raise FinanceError("Invalid Finance SDK page")
        return result["chatdata"]

    def decode(self, row):
        from cryptography.hazmat.primitives import serialization
        from cryptography.hazmat.primitives.asymmetric import padding
        version = row["publickey_ver"]
        if type(version) is not int or not 0 < version < (1 << 32):
            raise FinanceError("Invalid private key version")
        pem = (self.key_dir / f"{version}.pem").read_bytes()
        key = serialization.load_pem_private_key(pem, password=None)
        wrapped = base64.b64decode(row["encrypt_random_key"], validate=True)
        clear_key = key.decrypt(wrapped, padding.PKCS1v15())
        result = self._read(self.lib.DecryptData, clear_key, row["encrypt_chat_msg"].encode())
        if result.get("msgid") != row["msgid"]:
            raise FinanceError("Archive identifiers do not match")
        return result
