"""Source-tree imports for the standalone workbench commands."""
from pathlib import Path
import sys

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "packages"))

from official_cli import CLI_PROJECT, npm_command
from waveacross_runtime import source_readers
from waveacross_runtime.inference import matches, norm, related_topic, structured_local_chat
from waveacross_runtime.source_readers import SourceError, feishu_auth, feishu_text, iso, scope_key, tencent_scope
from waveacross_runtime.vendor_cli import ProviderCLI, auth_url, identifier, login_url, moment
