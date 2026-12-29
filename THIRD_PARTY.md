# Licenses and attribution

The root MIT license applies to original WaveAcross software except where a component carries its own license.

| Component | License and source |
| --- | --- |
| WaveAcross Odoo governance and workspace addons | Both manifests specify LGPL-3. See the [LGPL](apps/odoo/addons/COPYING.LESSER) and [accompanying GPL](apps/odoo/addons/COPYING). Odoo runs from its upstream container image. |
| Pi Web UI, Pi Web, Vaadin, Lit, Pico and bundled dependencies | Versioned attribution and upstream license texts in [component notices](apps/web/vendor/component-notices.txt). [Build inputs](apps/web/components/README.md). |
| D3 modules and world-atlas | The [geography bundle](apps/web/vendor/geo.js) includes the applicable notices. Natural Earth base geography and [places](apps/web/vendor/places.js) use public-domain data. |
| ical.js | Mozilla Public License 2.0, reproduced in the [bundle](apps/web/vendor/ical.js). [Upstream source](https://github.com/kewisch/ical.js). |
| Hanken Grotesk in the WaveAcross wordmark | [SIL Open Font License](assets/brand/source/OFL-Hanken-Grotesk.txt). [Brand assets](assets/brand/README.md). |
| Optional Microsoft Teams reader | [MSAL Python](https://github.com/AzureAD/microsoft-authentication-library-for-python), [PyJWT](https://github.com/jpadilla/pyjwt) and [webvtt-py](https://github.com/glut23/webvtt-py) (MIT), installed from [pinned wheels](apps/odoo/teams-requirements.txt). |
| Optional Tencent Meeting connector | [Tencent Meeting CLI](https://github.com/TencentCloud/tencentmeeting-cli/tree/v1.1.5) (MIT), installed separately from the [locked npm distribution](apps/workbench/official-cli/package-lock.json). |
| Slack event worker | [Slack Python SDK](https://github.com/slackapi/python-slack-sdk) ([MIT](https://github.com/slackapi/python-slack-sdk/blob/main/LICENSE)), installed only in the [optional worker image](apps/odoo/slack_events/requirements.txt). |
| Feishu event worker | [Lark OpenAPI Python SDK](https://github.com/larksuite/oapi-sdk-python) (MIT), installed only in the [optional worker image](apps/odoo/feishu_events/requirements.txt). |
| Optional model, server images and external connectors | Downloaded separately by the operator. Their respective upstream license and service terms apply. |
