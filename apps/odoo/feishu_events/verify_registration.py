"""Exercise the pinned SDK and local binding without a Feishu tenant."""
import base64
from contextlib import redirect_stderr
import gzip
from io import StringIO
import json
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import Mock, patch
from urllib.parse import parse_qs, urlsplit

from launch import configure_feishu
from feishu_registration import register


class Registration(unittest.TestCase):
    def test_device_confirmation_then_bind(self):
        responses = [
            {"supported_auth_methods": ["client_secret"]},
            {"verification_uri_complete": "https://accounts.feishu.cn/confirm", "device_code": "fixture"},
            {"client_id": "cli_fixture", "client_secret": "fixture-secret"},
        ]
        with TemporaryDirectory() as tmp, redirect_stderr(StringIO()) as display:
            path = Path(tmp) / "feishu.apps"
            path.write_text("{}")
            with patch("requests.post", side_effect=[Mock(json=lambda r=r: r) for r in responses]) as http:
                configure_feishu(path, "org", False, register)
            actions = [parse_qs(call.kwargs["data"])["action"][0] for call in http.call_args_list]
            self.assertEqual(actions, ["init", "begin", "poll"])
            url = urlsplit(display.getvalue().splitlines()[-1])
            params = parse_qs(url.query)
            self.assertEqual((url.hostname, params["createOnly"]), ("accounts.feishu.cn", ["true"]))
            data = base64.urlsafe_b64decode(params["addons"][0] + "===")
            options = json.loads(gzip.decompress(data))
            self.assertFalse(options["preset"])
            self.assertEqual(set(options["scopes"]), {"tenant"})
            self.assertCountEqual(options["scopes"]["tenant"], ["im:chat:read", "im:message:readonly", "im:message.group_msg"])
            self.assertCountEqual(options["events"]["items"]["tenant"], ["im.message.receive_v1", "im.message.recalled_v1"])
            self.assertNotIn("fixture-secret", display.getvalue())
            self.assertEqual(json.loads(path.read_bytes())["org"]["secret"], "fixture-secret")
            before = path.read_bytes()
            with self.assertRaisesRegex(ValueError, "already has"):
                configure_feishu(path, "org", False, Mock(side_effect=AssertionError))
            from lark_oapi.scene.registration import AppAccessDeniedError
            responses[-1] = {"error": "access_denied"}
            with patch("requests.post", side_effect=[Mock(json=lambda r=r: r) for r in responses]), self.assertRaises(AppAccessDeniedError):
                configure_feishu(path, "other", False, register)
            self.assertEqual(path.read_bytes(), before)

    def test_binding_added_during_confirmation_wins(self):
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / "feishu.apps"
            path.write_text("{}")

            def delayed_confirmation():
                configure_feishu(path, "org", False, lambda: {"id": "cli_first", "secret": "first"})
                return {"id": "cli_later", "secret": "later"}

            with self.assertRaisesRegex(ValueError, "while waiting"):
                configure_feishu(path, "org", False, delayed_confirmation)
            self.assertEqual(json.loads(path.read_bytes())["org"]["id"], "cli_first")


if __name__ == "__main__":
    unittest.main()
