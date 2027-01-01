"""Replay synthetic incoming evidence against the installed ranker and local BGE-M3.

Run inside the model-enabled Odoo container with the workspace add-on and
waveacross_runtime on PYTHONPATH. No database, account, or provider token is used.
"""
import json
from time import monotonic
from unittest.mock import patch

from topic_ranking import rank_evidence


TOPICS = [
    ("电池低温续航", "在 5°C 下样机带载运行四小时后断电。", "相同电芯和负载"),
    ("望远镜交接", "柏林天亮后由夏威夷继续拍摄彗星。", "两站使用相同曝光时长"),
    ("志愿者排班", "周六下午服务台需要两名志愿者同时值班。", "社区开放日"),
    ("显微镜标定", "用 10 微米标准尺核对显微镜像素尺寸。", "相同物镜倍数"),
]
DIRECT = [
    ("同一块电芯在五度环境重复放电，只运行了三个半小时。", 0),
    ("At 5°C the same loaded battery shut down after four hours.", 0),
    ("夏威夷台站已经接拍彗星，曝光仍是 30 秒。", 1),
    ("Hawaii resumed comet imaging at dawn with the same exposure.", 1),
    ("周六下午咨询台已排到两位志愿者。", 2),
    ("Two volunteers staffed the community desk on Saturday afternoon.", 2),
    ("换上同一物镜后，再次测了标准尺的每像素微米数。", 3),
    ("Calibration slide measured ten microns under the same objective.", 3),
    ("今天午饭改到十二点半。", None),
    ("Thanks everyone, see you next week!", None),
    ("电池低温续航小组的发票已经寄出。", None),
    ("望远镜交接和显微镜标定的文件夹已经改名。", None),
    ("Can someone send the meeting link?", None),
    ("志愿者排班的群头像换好了。", None),
    ("这个结果更好。", None),
    ("The screenshot is attached.", None),
]

INDIRECT = [
    ("换成同一批电芯，在冷库里只撑过了前半班。", 0),
    ("Under an identical load the refrigerated pack cut out halfway through our shift.", 0),
    ("第二站比约定晚半小时接到图像，晨光已经影响最后两张。", 1),
    ("The second observatory picked up the target half an hour after first light.", 1),
    ("开放日午后有一小时只剩一人值守。", 2),
    ("The welcome desk had one person on duty between two and three.", 2),
    ("同一块玻片换到第二台仪器后，每个刻度占的像素数不同。", 3),
    ("With the same objective the reference slide now covers two fewer pixels per division.", 3),
    ("电池低温续航的文件夹里放了供应商寄来的新年贺卡。", None),
    ("Battery runtime team: please rename the shared drive folder.", None),
    ("望远镜交接的会议室预订费已经报销。", None),
    ("Please put the Hawaii comet handoff meeting invoice on my expense report.", None),
    ("志愿者排班小组找我借了 HDMI 转接头。", None),
    ("显微镜标定这场会的投影仪没声音，有人来修吗？", None),
    ("The calibration team is ordering lunch. Two vegetarian meals, please.", None),
    ("电池低温续航、望远镜交接两个项目的周报发票已归档。", None),
]


def evaluate():
    rows = [dict(topic=str(i), version=1, title=t, finding=f, conditions=c)
            for i, (t, f, c) in enumerate(TOPICS)]
    # Use an isolated vector cache. Production keys it by database and organization.
    with patch("topic_ranking.worker_cache", return_value=({}, ("evaluation", 1))):
        for batch, cases in (("direct", DIRECT), ("indirect", INDIRECT)):
            for text, expected in cases:
                start = monotonic()
                found, _ = rank_evidence(None, text, rows, start + 35)
                print(json.dumps(dict(batch=batch, text=text, expected=expected, actual=found,
                                      seconds=round(monotonic() - start, 2)), ensure_ascii=False), flush=True)


if __name__ == "__main__":
    evaluate()
