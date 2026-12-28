"""Exercise the Slack SDK against local HTTP and WebSocket fixtures only."""
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
import json
import logging
from queue import Queue
from threading import Event, Thread
from urllib.parse import parse_qs, urlsplit

from slack_sdk import WebClient
from slack_sdk.socket_mode import SocketModeClient
from websockets.sync.server import serve

from worker import history_page, joined_channels, receiver


class Fixture(BaseHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_POST(self):
        route = urlsplit(self.path)
        if route.path == "/auth.test":
            data = dict(team_id="T1", user_id="U1", team="Lab", bot_id="B1")
        elif route.path == "/apps.connections.open":
            data = {"url": self.server.ws_url}
        elif route.path in ("/conversations.history", "/conversations.replies"):
            query = parse_qs(route.query or self.rfile.read(int(self.headers.get("Content-Length", 0))).decode())
            assert query["channel"] == ["C1"] and query["oldest"] == ["1700000001.000001"]
            assert query["latest"] == ["1700000009.000001"]
            if query.get("cursor") == ["limited"]:
                self.send_response(429)
                self.send_header("Content-Type", "application/json")
                self.send_header("Retry-After", "92")
                self.end_headers()
                self.wfile.write(b'{"ok":false,"error":"ratelimited"}')
                return
            if route.path.endswith("replies"):
                assert query["ts"] == ["1700000001.000001"]
                data = {"messages": [{"text": "reply"}]}
            elif query.get("cursor") == ["expired"]:
                data = {"ok": False, "error": "invalid_cursor"}
            else:
                data = {"messages": [{"text": "root"}], "response_metadata": {"next_cursor": "older"}}
        elif route.path == "/users.conversations":
            query = parse_qs(route.query or self.rfile.read(int(self.headers.get("Content-Length", 0))).decode())
            assert query["types"] == ["public_channel"]
            channel = dict(id="C1", name="hardware", is_channel=True, is_private=False, is_shared=False)
            if query.get("cursor") == ["next"]:
                data = {"channels": [dict(channel, id="C2", name="research")]}
            else:
                data = {"channels": [channel] + [dict(channel, id="C3", **{flag: True}) for flag in
                        ("is_shared", "is_private", "is_archived", "is_ext_shared", "is_pending_ext_shared")],
                        "response_metadata": {"next_cursor": "next"}}
        else:
            raise AssertionError(route.path)
        body = json.dumps({"ok": True, **data}).encode()
        self.send_response(200)
        self.send_header("Content-Type", "application/json")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    do_GET = do_POST


def verify():
    logging.disable(logging.CRITICAL)
    peers, done = Queue(), Event()
    delivered = []

    def accept(ws):
        peers.put(ws)
        done.wait(timeout=25)

    def deliver(event):
        if event["text"] == "uncommitted":
            raise RuntimeError("Simulated database failure")
        delivered.append(event["text"])

    with serve(accept, "127.0.0.1", 0) as server, ThreadingHTTPServer(("127.0.0.1", 0), Fixture) as api:
        api.ws_url = f"ws://127.0.0.1:{server.socket.getsockname()[1]}/events"
        for listener in (server, api):
            Thread(target=listener.serve_forever, daemon=True).start()
        web = WebClient(token="xoxb-fixture", base_url=f"http://127.0.0.1:{api.server_port}/", timeout=3)
        web.proxy = None
        identity = web.auth_test()
        assert joined_channels(web) == {"C1": "hardware", "C2": "research"}
        params = dict(channel="C1", oldest="1700000001.000001", latest="1700000009.000001", limit=100)
        assert history_page(web, {"params": params})["result"]["response_metadata"]["next_cursor"] == "older"
        reply = history_page(web, {"params": dict(params, ts=params["oldest"])})
        assert reply["result"]["messages"][0]["text"] == "reply"
        assert history_page(web, {"params": dict(params, cursor="expired")}) == {"error": "invalid_cursor"}
        assert history_page(web, {"params": dict(params, cursor="limited")}) == {"error": "ratelimited", "delay": 92}
        print("Slack recovery: channel and thread bounds, expired cursor and 92-second Retry-After passed.")
        client = SocketModeClient(app_token="xapp-fixture", web_client=web, concurrency=1, auto_reconnect_enabled=False)
        client.proxy = None
        client.socket_mode_request_listeners.append(receiver(identity, deliver))
        try:
            client.connect()
            ws = peers.get(timeout=5)
            def send(tag, **changes):
                payload = dict(type="event_callback", team_id="T1", event_id=tag,
                               authorizations=[dict(is_bot=True, user_id="U1", team_id="T1")],
                               event=dict(type="message", channel="C1", text=tag))
                payload.update(changes)
                ws.send(json.dumps(dict(type="events_api", envelope_id=tag, payload=payload)))
            for tag, changes in [("ok", {}), ("other", dict(team_id="T2")),
                                 ("shared", dict(is_ext_shared_channel=True)), ("wrong-bot", dict(authorizations=[]))]:
                send(tag, **changes)
                assert json.loads(ws.recv(timeout=3))["envelope_id"] == tag
            send("uncommitted")
            send("retried")
            assert json.loads(ws.recv(timeout=3))["envelope_id"] == "retried"
            assert delivered == ["ok", "retried"]
            print("Slack SDK loopback: two directory pages, 5 ACKs, no ACK for failed write, workspace and bot isolation passed.")
        finally:
            done.set()
            client.close()
            api.shutdown()
            server.shutdown()


if __name__ == "__main__":
    verify()
