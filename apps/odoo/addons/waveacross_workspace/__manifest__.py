{
    "name": "WaveAcross Research Workspace",
    "summary": "Member portal for meeting maps, research topics and approved source excerpts",
    "author": "WaveAcross",
    "version": "20.0.2.0.131",
    "license": "LGPL-3",
    "depends": ["waveacross_governance", "google_account"],
    "assets": {
        "mail.assets_public": [
            "waveacross_workspace/static/src/camera.js",
            "waveacross_workspace/static/src/post_status.js",
        ],
        "web.assets_frontend": [
            "waveacross_workspace/static/src/map_updates.js",
            "waveacross_workspace/static/src/revision.js",
            "waveacross_workspace/static/src/install.js",
            "waveacross_workspace/static/src/install.xml",
            "waveacross_workspace/static/src/push.js",
            "waveacross_workspace/static/src/push.xml",
        ],
    },
    "data": ["views/navigation.xml", "views/contacts.xml", "views/workspace.xml", "views/sources.xml", "views/recording.xml", "views/tencent.xml", "views/meet.xml", "views/calls.xml",
             "data/sources.xml", "data/calls.xml", "data/push.xml"],
    "installable": True,
}
