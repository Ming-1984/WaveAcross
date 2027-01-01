import base64
import hashlib
import logging
import secrets
import time
from urllib.parse import quote_plus, urlencode, urlsplit

import requests

from odoo import SUPERUSER_ID
from odoo.addons.auth_oauth.controllers.main import OAuthLogin
from odoo.addons.portal.controllers.web import Home as PortalHome
from odoo.addons.web.controllers.utils import _get_login_redirect_url
from odoo.exceptions import AccessDenied
from odoo.http import Controller, request, route
from odoo.http.session import authenticate


START = "/waveacross/auth/github"
CALLBACK = START + "/callback"
SECRET_KEY = "waveacross.github.client_secret"
PENDING = "waveacross_github_login"
ERROR = "/web/login?oauth_error=2"
HOME = "/waveacross/home"
_logger = logging.getLogger(__name__)
GITHUB_ERRORS = {
    "timeout": "连接 GitHub 超时，请重新点击 GitHub 登录。",
    "network": "暂时无法连接 GitHub，请稍后重试。",
    "state": "此次 GitHub 登录已结束，请重新点击 GitHub 登录。",
    "email": "请在 GitHub 验证主邮箱后重试。",
    "denied": "GitHub 授权已取消。",
    "provider": "GitHub 未能完成此次授权，请重新登录。",
}


def github_failure(reason, stage, status=None):
    _logger.info("GitHub login failed: reason=%s stage=%s status=%s", reason, stage, status)
    return request.redirect(ERROR + "&github_reason=" + reason)


def settings():
    provider = request.env.ref("waveacross_governance.provider_github").sudo()
    params = request.env["ir.config_parameter"].sudo()
    return provider, params.get_str(SECRET_KEY)


class WaveAcrossLogin(OAuthLogin, PortalHome):
    @route()
    def web_login(self, *args, **kw):
        response = super().web_login(*args, **kw)
        if response.is_qweb and request.params.get("oauth_error") == "2":
            message = GITHUB_ERRORS.get(request.params.get("github_reason"))
            if message:
                response.qcontext["error"] = message
        return response

    @route()
    def index(self, *args, **kw):
        if args or kw:
            return super().index(*args, **kw)
        return request.redirect(HOME)

    def _login_redirect(self, uid, redirect=None):
        return super()._login_redirect(uid, redirect=redirect or HOME)

    def get_state(self, provider):
        state = super().get_state(provider)
        if not request.params.get("redirect"):
            state["r"] = quote_plus(HOME)
        return state

    def list_providers(self):
        providers = super().list_providers()
        github, client_secret = settings()
        for item in providers.copy():
            if item["id"] == github.id:
                if github.client_id and client_secret:
                    item["auth_link"] = START + "?" + urlencode({"redirect": request.params.get("redirect") or ""})
                else:
                    providers.remove(item)
        return providers


class GitHubCallback(Controller):
    @route(HOME, type="http", auth="user", methods=["GET"], sitemap=False)
    def home(self, **kw):
        if "waveacross.verification" in request.env:
            return request.redirect("/my/waveacross/workspace")
        return request.redirect("/odoo" if request.env.user._is_internal() else "/my/waveacross")

    @route(START, type="http", auth="public", methods=["GET"], sitemap=False)
    def start(self, redirect="", **kw):
        github, client_secret = settings()
        if not (github.enabled and github.client_id and client_secret):
            return request.not_found()
        callback = request.env["ir.config_parameter"].sudo().get_str("web.base.url").rstrip("/") + CALLBACK
        if urlsplit(callback).scheme != "https" and urlsplit(callback).hostname not in ("127.0.0.1", "localhost", "::1"):
            return request.redirect(ERROR)
        state = secrets.token_urlsafe(32)
        verifier = secrets.token_urlsafe(48)
        challenge = base64.urlsafe_b64encode(hashlib.sha256(verifier.encode()).digest()).decode().rstrip("=")
        destination = HOME
        if redirect.startswith(("/my/", "/odoo/")) or redirect.partition("?")[0] in ("/my", "/odoo"):
            if "\\" not in redirect:
                destination = redirect
        request.session[PENDING] = dict(state=state, verifier=verifier, callback=callback,
                                        destination=destination, expires=time.time() + 600)
        query = urlencode(dict(client_id=github.client_id, scope="user:email", redirect_uri=callback,
                               state=state, code_challenge=challenge, code_challenge_method="S256"))
        return request.redirect("https://github.com/login/oauth/authorize?" + query, local=False)

    @route(CALLBACK, type="http", auth="public", methods=["GET"], sitemap=False, readonly=False)
    def callback(self, state="", code="", **kw):
        pending = request.session.get(PENDING, {})
        github, client_secret = settings()
        if not (github.enabled and github.client_id and client_secret and pending
                and pending["expires"] >= time.time()
                and secrets.compare_digest(state.encode(), pending["state"].encode())):
            return github_failure("state", "callback")
        request.session.pop(PENDING)
        if not code:
            return github_failure("denied" if kw.get("error") == "access_denied" else "provider", "callback")
        stage = "token"
        try:
            token = requests.post("https://github.com/login/oauth/access_token", headers={"Accept": "application/json"},
                                  data=dict(client_id=github.client_id, client_secret=client_secret, code=code,
                                            redirect_uri=pending["callback"], code_verifier=pending["verifier"]),
                                  allow_redirects=False, timeout=10)
            token.raise_for_status()
            headers = {"Authorization": "Bearer " + token.json()["access_token"], "Accept": "application/vnd.github+json"}
            stage = "profile"
            profile = requests.get("https://api.github.com/user", headers=headers, timeout=10)
            profile.raise_for_status()
            identity = profile.json()
            stage = "emails"
            emails = requests.get("https://api.github.com/user/emails", headers=headers, timeout=10)
            emails.raise_for_status()
            email = next((e["email"] for e in emails.json() if e["primary"] and e["verified"]), None)
            if not email:
                return github_failure("email", stage)
            if not isinstance(identity.get("id"), int) or identity["id"] <= 0:
                return github_failure("provider", "profile")
            stage = "local_login"
            validation = {"user_id": str(identity["id"]), "name": identity.get("name") or identity["login"], "email": email}
            # Odoo authenticates with a local session credential. Keep the GitHub token out of storage.
            key = secrets.token_urlsafe(48)
            login = request.env["res.users"].with_user(SUPERUSER_ID)._auth_oauth_signin(
                github.id, validation, {"access_token": key, "state": "{}"})
            if not login:
                return request.redirect(ERROR)
            request.env.cr.commit()
            info = authenticate(request.session, request.env, {"login": login, "token": key, "type": "oauth_token"})
            return request.redirect(_get_login_redirect_url(info["uid"], pending["destination"]))
        except requests.Timeout:
            return github_failure("timeout", stage)
        except requests.HTTPError as exc:
            return github_failure("provider", stage, exc.response.status_code)
        except requests.RequestException:
            return github_failure("network", stage)
        except (ValueError, KeyError):
            return github_failure("provider", stage)
        except AccessDenied:
            _logger.info("GitHub login denied by local account policy")
            return request.redirect(ERROR)
