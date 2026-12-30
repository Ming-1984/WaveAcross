# 地图上的交流与跟进

一次跨城讨论结束后，成员应当能从原来的地点回到会议，读到最新判断，看到判断依据，再决定是否跟进。会议预览只展示当前组织已发布的内容。资料审核、个人提醒和组织验证分别保存，取消提醒不会交回验证任务。

## 样本与证据

| 范围 | 查看了什么 | 取舍 |
| --- | --- | --- |
| [1,000 个开源项目](activity-evidence.csv) | 对[固定版本的 README](readme-1000.csv)重新检索。地图 132 项、动态和渲染 491 项、身份授权 270 项、同步或工具接口 254 项、音视频 64 项、提醒或总结 228 项。方向有重叠。 | 用于挑选可复用的项目。每格是首次匹配的行号和短语，空格表示规则未命中。关键词不能证明兼容性或运行质量。 |
| [100 个地图示例](map-examples.csv) | MapLibre GL JS、OpenLayers 各 50 个。动态与更新 17、投影与视角 22、符号及连线 21、密度聚合 20、交互及无障碍 20。 | 依文件名归类并定位源码中的地图相关词。只在 WaveAcross 中实测下述取舍。 |
| [107 个触发器实现](connector-patterns.csv) | n8n 的 53 个 Webhook 和 14 个轮询声明，以及 Activepieces 的 40 处触发器注册。认证一列指向同一个源文件的声明行。 | 这是代码阅读索引。一个服务可以有多种实现。没有引入这两个服务或复制其代码。 |

## 从地图回到讨论

- [MapLibre 路径示例](https://maplibre.org/maplibre-gl-js/docs/examples/animate-a-line/)和 [OpenLayers 动态聚合](https://openlayers.org/en/latest/examples/clusters-dynamic.html)分别处理更新与密度。现有 [D3 地理投影](https://d3js.org/d3-geo/path)足以绘制城市连线。手机聚合图同时突出最多两场跨城活动，宽屏最多四场，选中会议时单独展示。没有地点的记录仍可从日期和搜索进入。
- 会议日程不证明参会。正在日程时间内但没有现场确认时显示时钟。新讨论和新材料按来源时间与可见时间中较晚的一项保留一小时。回放使用历史时间，不叠加今天的待办。动态路径与波纹播放四秒，遵循[减少动态效果设置](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion)。
- 在组织会议预览、议题页或地图对话的议题回答中设置站内提醒。输入「我的提醒」查看，输入「提醒我跟进」选择议题。只有点击确认才写入。工作台列出当前组织最靠前的六条，完整列表在地图对话中分页。
- 每位成员可以为每个议题或已结束的站内会议各设一条私人提醒。提醒引用议题标识或会议记录，只另存到期时间。到期会在打开的组织地图下一次成功刷新后标出，关联会议不在当前日期也能从对话找回。发布内容撤下或成员资格失效后，原文不会从提醒中重新出现。当前没有离线推送、短信和群内催办。

[站内会后记录](../../apps/odoo/README.md#会后记录和个人提醒)按成员当前权限读取 Odoo Discuss 的可共享发言。启用本地摘录后，后台任务从新会议最近一页聊天中选择引用。工作区和地图助手只接收会议标题和提醒信息，查看引文时回到会议页。确认后的研究判断仍需单独发布。

## 纪要里的下一步

[Notion 的会议笔记](https://www.notion.com/help/ai-meeting-notes)把会议要点和行动事项放在一起。[Teams 回顾](https://support.microsoft.com/en-us/office/recap-in-microsoft-teams-c2e3a0fe-504f-4b2c-bf85-504938f110ef)让参会者回到会议核对摘要和跟进事项。WaveAcross 的[共享纪要](../../apps/odoo/README.md#外部会议的要点和跟进)保留原文入口，在手机上将下一步和提醒按钮放在要点前。建议来自已共享文字，不推断责任人、截止时间或其他会场的授权。成员确认后才在自己的工作台设置提醒。

## 接入决策

| 来源 | 官方能力及下一步 |
| --- | --- |
| [腾讯会议](https://meeting.tencent.com/meeting-cli/index.html)和[飞书](https://open.feishu.cn/document/server-docs/im-v1/message/list) | 保留[个人 CLI 与组织采集](../../apps/workbench/来源授权.md)的独立授权。个人预览不能自动扩大组织读取范围。 |
| [企业微信](https://developer.work.weixin.qq.com/document/path/91361)和普通微信 | 当前支持[获准的企业内部群存档](../../apps/workbench/企业微信接入.md)。普通微信群未验证可读取全部历史的官方接口，保留授权摘录导入。 |
| [Telegram](https://core.telegram.org/bots/faq)和 [Slack](https://docs.slack.dev/apis/events-api/) | [Telegram 选群与轮询](../../apps/odoo/README.md#连接-telegram-群)已在 Odoo 隔离库验证。Bot API 返回为测试样本，真实收件待验证。[Slack 频道](../../apps/odoo/README.md#连接-slack-频道)采用官方 [Socket Mode SDK](https://docs.slack.dev/tools/python-slack-sdk/socket-mode/)，本机回环验证了投递及确认。用频道和原始时间戳处理[更正](https://docs.slack.dev/reference/events/message/message_changed/)与[删除](https://docs.slack.dev/reference/events/message/message_deleted/)。[频道历史](https://docs.slack.dev/reference/methods/conversations.history/)和[跟帖](https://docs.slack.dev/reference/methods/conversations.replies/)补收已验证本地回环、授权起点和限流重试。未验证真实租户的配额和可读范围。 |
| [Google Meet](https://developers.google.com/workspace/meet/api/guides/artifacts) | [独立授权与转写摘录](../../apps/odoo/README.md#连接-google-meet)已通过隔离测试。会议、转写和发言条目各自分页。用户级[订阅](https://developers.google.com/workspace/events/guides/events-meet)只覆盖本人拥有的会议空间。[私人转写提醒](../../apps/odoo/README.md#google-meet-转写提醒)使用定时查询，真实租户未验证，未部署事件订阅。 |
| [Zoom](https://developers.zoom.us/docs/api/meetings/) | [个人连接](../../apps/odoo/README.md#连接-zoom)按摘要生成时间轮询本人主持的会议。使用会议实例 UUID 复查摘录。本机验证了延迟生成、轮换、跨组织分享范围和撤权，未验证真实租户。[官方 MCP](https://developers.zoom.us/docs/mcp/servers/connect-to-zoom-mcp-servers/) 也需注册应用，保留给个人 Agent 按需查询。 |
| [Teams](https://learn.microsoft.com/en-us/graph/teams-changenotifications-callrecording-and-calltranscript) | [成员级连接](../../apps/odoo/README.md#连接-microsoft-teams)使用 [MSAL](https://learn.microsoft.com/en-us/entra/msal/python/getting-started/acquiring-tokens) 和[日历视图](https://learn.microsoft.com/en-us/graph/api/user-list-calendarview?view=graph-rest-1.0)。按[入会链接](https://learn.microsoft.com/en-us/graph/api/onlinemeeting-get?view=graph-rest-1.0)匹配[转写列表](https://learn.microsoft.com/en-us/graph/api/onlinemeeting-list-transcripts?view=graph-rest-1.0)，仅在预览、确认和复核时读取[内容](https://learn.microsoft.com/en-us/graph/api/calltranscript-get?view=graph-rest-1.0)。[全量增量接口](https://learn.microsoft.com/en-us/graph/api/calltranscript-delta?view=graph-rest-1.0)不支持个人委托权限。先使用轮询，不要求租户应用级授权。隔离测试已通过，未测试真实租户或事件订阅。 |
| 站内音视频 | 已在[站内会议](../../apps/odoo/README.md#站内音视频)中复用 Odoo Discuss 的设备预览、WebRTC、聊天和在线状态。若需要独立媒体层，对照 [LiveKit](https://docs.livekit.io/transport/encryption/) 的加密媒体与密钥分发。端到端加密的媒体需要由获准解密的参与端提供转录。不可假定录制服务或模型能直接读取音视频。 |

## 从议题找到交流对象

[Discord 的活动订阅](https://support.discord.com/hc/en-us/articles/4409494125719-Scheduled-Events)让成员主动表达兴趣并取消。[Slack Connect 的私信邀请](https://slack.com/help/articles/1500001422062-Use-Slack-Connect-to-start-a-DM-with-someone-at-another-company)把邀请、同意和结束对话分开。WaveAcross 采用这两个交互，范围缩到一个组织的一版议题。认领验证、出席会议、在群里发言都不会自动进入名单。

[地图查询](../../apps/web/assistant-search.js)优先显示待回应的邀请，其次是已接受的邀请和仍可邀请的议题。点进议题后才看到显示名。双方另行决定是否发起组织会议，界面在开会前注明组织可见范围。尚未开放跨组织私信。

热门议题使用 [Odoo 门户分页](../../apps/odoo/addons/waveacross_workspace/portal.py)。邀请排在可交流成员之前，每页合计最多八项。按 [GOV.UK 的分页建议](https://design-system.service.gov.uk/components/pagination/)保留前后页链接。链接携带议题版本和来源会议，翻页后回到交流区。

### 先匹配问题，再查交流意愿

在四个合成议题里检索「谁愿意一起复测低温开机失败」时，如果先过滤无人开放的议题，原先的匹配规则会把问题引到「低温电池续航」。现在[按组织匹配](../../apps/odoo/addons/waveacross_workspace/topic_search.py)会保留无人开放的「低温冷启动」。模型既不读成员名单，也不决定邀请谁。

沿用 [BGE-M3](https://huggingface.co/BAAI/bge-m3) 和 [Ollama 批量嵌入](https://docs.ollama.com/capabilities/embeddings)。[找人查询的判定](../../packages/waveacross_runtime/inference.py)要求至少两条可读议题。整段匹配分数达到 0.65 且领先 0.06 时，仍需排除同名议题。其余情况按下表核对。

| 问题与议题标题 | 额外条件 |
| --- | --- |
| 都含汉字，或都不含汉字 | 整段分数至少 0.60，领先至少 0.06，原文至少有两处匹配词组。 |
| 仅一方含汉字 | 整段分数至少 0.50，领先至少 0.09。再用最接近的三个标题复核，第一名须保持一致，标题分数至少 0.63，领先至少 0.08。 |

这些分数是本地小样本的试用阈值。跨文字系统的标题核对能找回部分英文提问，但仍会漏掉有效结果。用户可自行核对原文。匹配会议发言或群消息时继续使用原有规则。

## 验收

[浏览器测试](../../tests/browser/activity.cjs)覆盖两种投影、回放、减少动态效果与密集状态过期。[组织环境](../../apps/odoo/verify_portal.py)从真实登录开始，分别走通摘要和会议预览的提醒操作。测试会议、群消息及模型返回值来自隔离样本。运行方法见[测试说明](../../tests/README.md)。
