"""Member fixtures used by both native and upgrade acceptance."""
import json
import subprocess

from lxml import html

SEED = """
from odoo.tests.common import new_test_user
from odoo.addons.waveacross_governance.models.governance import POLICY_VERSION
from datetime import timedelta
from unittest.mock import patch
from odoo import fields
import json
if pre_upgrade:
    owner = new_test_user(env, login=prefix+'-owner', password=password, groups='base.group_portal')
    reviewer = new_test_user(env, login=prefix+'-review', groups='waveacross_governance.group_platform_reviewer')
    person = new_test_user(env, login=prefix, name='研究成员', password=password, groups='base.group_portal')
    peer = new_test_user(env, login=prefix+'-peer', name='项目复核人', password=password, groups='base.group_portal')
else:
    owner, reviewer, person, peer = [env["res.users"].search([("login", "=", prefix + suffix)]).ensure_one()
                                     for suffix in ("-owner", "-review", "", "-peer")]
items = []
for title in (('研究甲','研究乙') if pre_upgrade else ('研究丙',)):
    org = env['waveacross.organization'].with_user(owner).create({'name':title, 'proof':'隔离验收项目'})
    if pre_upgrade and not native:
        # These two fixtures represent pre-upgrade organizations with SQLite editions.
        env.cr.execute("UPDATE waveacross_organization SET native_editions=false, native_meetings=false WHERE id=%s", [org.id])
        org.invalidate_recordset()
    org.with_user(reviewer)._transition('approve','核验项目负责人')
    m = env['waveacross.membership'].with_user(owner)._nominate(org.id,person.login,'internal')
    m.with_user(person)._transition('claim')
    m.with_user(owner)._transition('business')
    m.with_user(reviewer)._transition('security')
    m.with_user(person)._transition('accept',policy=POLICY_VERSION)
    with patch.object(fields.Datetime,'now',return_value=m.sudo().review_after+timedelta(seconds=1)):
        m.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
    if not items:
        if pre_upgrade:
            analyst = new_test_user(env, login=prefix+'-analyst', name='独立验证人', password=password, groups='base.group_portal')
            task_member = env['waveacross.membership'].with_user(owner)._nominate(org.id,analyst.login,'internal')
            task_member.with_user(analyst)._transition('claim')
            task_member.with_user(owner)._transition('business')
            task_member.with_user(reviewer)._transition('security')
            task_member.with_user(analyst)._transition('accept',policy=POLICY_VERSION)
            with patch.object(fields.Datetime,'now',return_value=task_member.sudo().review_after+timedelta(seconds=1)):
                task_member.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
        p = env['waveacross.membership'].with_user(owner)._nominate(org.id,peer.login,'internal')
        p.with_user(peer)._transition('claim')
        p.with_user(owner)._transition('business')
        p.with_user(reviewer)._transition('security')
        p.with_user(peer)._transition('accept',policy=POLICY_VERSION)
        with patch.object(fields.Datetime,'now',return_value=p.sudo().review_after+timedelta(seconds=1)):
            p.with_user(reviewer)._transition('promote',reason='隔离测试推进试用期时钟')
        org.with_user(reviewer)._transition('delegate','项目复核职责',peer.login)
    items.append([org.sudo().external_key,m.id])
env.cr.commit()
print('WA_RESULT '+json.dumps(items))
if pre_upgrade:
    legacy = env['res.users.apikeys'].with_user(person)._generate('waveacross.research.%s'%items[0][1],
        'QA legacy summary access', fields.Datetime.now()+timedelta(hours=1))
    env.cr.commit()
    print('WA_LEGACY '+legacy)
"""


def csrf(page):
    page.raise_for_status()
    return html.fromstring(page.content).xpath('//input[@name="csrf_token"]/@value')[0]


def seed(container, prefix, password, pre_upgrade, *, native=False):
    code = f"native={native!r}\npre_upgrade={pre_upgrade!r}\nprefix={prefix!r}\npassword={password!r}\n" + SEED
    result = subprocess.run(["docker", "exec", "-i", container, "sh", "-ec",
                             'exec odoo shell --no-http -c "$(ls -t /tmp/wa-*.conf | head -1)" -d waveacross'],
                            input=code.encode(), stdout=subprocess.PIPE, check=True)
    items = json.loads(next(line[10:] for line in result.stdout.decode().splitlines() if line.startswith("WA_RESULT ")))
    if not pre_upgrade:
        return items[0]
    legacy_headers = {"Authorization":"Bearer " + next(line[10:] for line in result.stdout.decode().splitlines() if line.startswith("WA_LEGACY "))}
    return items, legacy_headers
