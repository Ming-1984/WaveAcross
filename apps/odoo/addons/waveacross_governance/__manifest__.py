{
    "name": "WaveAcross Organization Governance",
    "author": "WaveAcross",
    "version": "20.0.1.0.16",
    "summary": "Reviewed organizations and invitation-only research memberships",
    "category": "Services",
    "license": "LGPL-3",
    "depends": ["portal", "auth_signup", "auth_passkey", "auth_oauth"],
    "data": [
        "security/security.xml",
        "data/github.xml",
        "views/backend.xml",
        "views/portal.xml",
        "views/login.xml",
    ],
    "application": True,
}
