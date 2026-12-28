from odoo import models
from odoo.exceptions import AccessDenied


class ResUsers(models.Model):
    _inherit = "res.users"

    def _auth_oauth_validate(self, provider, access_token):
        # GitHub identities are accepted only after our server exchanges a bound code.
        if provider == self.env.ref("waveacross_governance.provider_github").id:
            raise AccessDenied()
        return super()._auth_oauth_validate(provider, access_token)
