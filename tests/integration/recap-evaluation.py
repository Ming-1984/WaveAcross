"""Run in an isolated Odoo shell with WA_RECAP_EVAL_MODEL set. No live records or writes."""
import os

from odoo.addons.waveacross_workspace.recap import select_messages

# Each row gives the transcript, expected point ordinals and pending action.
# A correction supersedes the older result. A cancellation is itself a decision.
CASES = [
    ('a01', ['会议结束了吗？', '下周还有会吗？'], [], None),
    ('a02', ['File 03', 'image_89.jpg', '附件 76'], [], None),
    ('a03', ['Hello all', 'Good morning!', 'See you tomorrow'], [], None),
    ('a04', ['When is the launch?', 'Please prepare a demo.'], [], 2),
    ('a05', ['辛苦了', '请确认交接时间。', '好的'], [], 2),
    ('a06', ['照片 12', '已收到', '先这样'], [], None),
    ('a07', ['配置 A 在 8 分钟后断流。', '配置 B 在 30 分钟后断流。', '请复核路由。'], [1, 2], 3),
    ('a08', ['Is the site ready?', 'The new site is live.', 'Thank you'], [2], None),
    ('a09', ['预算获批 20 万元。', '请通知财务确认额度。'], [1], 2),
    ('a10', ['已确定采用方案二。', '会议到此结束。'], [1], None),
    ('a11', ['在三种配置下通过了全部测试。', '请整理记录。'], [1], 2),
    ('a12', ['File 34 failed its integrity check.', 'File 35 passed.', 'Please review the logs.'], [1, 2], 3),
    ('a13', ['已经转移到 7 号站。', '更正，实际转移到 9 号站。'], [2], None),
    ('a14', ['Please test the latest design.', 'No longer needed.'], [2], None),
    ('a15', ['今天的会议取消了。', '请联系新主持人。'], [1], 2),
    ('a16', ['The camera reached 45°C.', 'The camera reached 45°C.', 'What time was this?'], [2], None),
    ('a17', [f'Image {i}' for i in range(1, 30)] + ['Camera 2 took 900 exposures.'], [30], None),
    ('a18', ['第一批样本只有七例合格。'] + [f'照片 {i}' for i in range(20)] + ['请整理统计表。'], [1], 22),
    ('a19', ['Test 8 lasted 10 seconds.', 'Test 8 lasted 10 minutes on the new build.'], [1, 2], None),
    ('a20', ['记录 43 已撤回。', '能不能重新发？'], [1], None),
    ('a21', ['The lab opened in May.', '请确认五月的报销单。'], [1], 2),
    ('a22', ['请更新海报。', '海报已经完成。'], [2], None),
    ('a23', ['测得的流量是 21', '测得的流量是 22'], [1, 2], None),
    ('a24', ['Thanks!', 'Please review the image.', 'We lost the first exposure.'], [3], 2),
    ('b01', ['请复核观测表。', '归档已完成。'], [2], 1),
    ('b02', ['Please send the chart.', 'Alignment completed.'], [2], 1),
    ('b03', ['请整理图像。', '整理已完成，请核对曝光时间。'], [], 2),
    ('b04', ["I'll send the images tomorrow."], [], 1),
    ('b05', ['请发送原图。', '请不要发送原图。'], [], None),
    ('b06', ['Please submit the notes.', 'Please do not submit the notes.'], [], None),
    ('b07', ['请确认轮班表。', '请准备晚餐。', '晚餐已就绪。'], [3], 1),
    ('b08', ['Please verify the map.', 'Please send the log.', 'Done.'], [3], 1),
]


def evaluate(model):
    exact = hits = selected = expected = actions = 0
    for name, lines, points, follow in CASES:
        notes = [{"id": i, "text": line} for i, line in enumerate(lines, 1)]
        refs = select_messages(model, notes)
        selected += len(refs["points"])
        expected += len(points)
        hits += len(set(refs["points"]) & set(points))
        actions += refs["follow"] == follow
        if refs["points"] == points and refs["follow"] == follow:
            exact += 1
        else:
            print(name, "expected", points, follow, "got", refs["points"], refs["follow"])
    print(model, "cases", len(CASES), "exact", exact, "action matches", actions,
          "correct quotes", hits, "selected", selected, "expected", expected)


evaluate(os.environ["WA_RECAP_EVAL_MODEL"])
