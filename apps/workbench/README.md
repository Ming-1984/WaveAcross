# 来源接入与审核工作台

本机工作台接收已授权来源的会议纪要和群聊消息。管理员按来源设置同步范围和整理方式，审核人选择可以共享的摘录，再发布到组织议题库。 [项目首页](../../README.zh-CN.md)

## 启动

在仓库根目录使用 Python 3.12 虚拟环境。先启动[组织门户](../odoo/README.md#连接实际工作台)，按部署说明设置组织 UUID 和来源库，再运行以下命令。

```sh
python -m pip install -r apps/workbench/requirements.txt
python apps/workbench/server.py --open
```

Windows 也可运行[打开组织工作台.cmd](../../scripts/打开组织工作台.cmd)。启动器通过一次性链接在默认浏览器建立当前进程的管理会话。需要换浏览器时，用 `python apps/workbench/server.py --link` 生成两分钟内有效的链接。请勿把管理链接发给成员。

- **成员**从[组织工作区](http://127.0.0.1:18875/my/waveacross/workspace)查看共享会议和议题。
- **本机操作者**在侧栏的「本机管理工具」打开「资料来源」，按[授权说明](来源授权.md)连接腾讯会议或飞书研究群。自动整理所需的 Pi 组件可从该页安装，也可运行[安装整理组件.cmd](../../scripts/安装整理组件.cmd)。

工作台只监听回环地址，默认端口为 8842。用 `--port` 更改端口时，同步设置 Odoo 参数 `waveacross.operator_port`。未配置的来源不会发起同步。

## 用 Pi 自动整理新到资料

在「资料来源」连接腾讯会议或选择飞书研究群，首次同步成功后进入该来源的「自动整理」。有本机 Pi 默认模型时，系统会自动识别。也可以直接在站内选择 OpenAI 模型，输入 API 密钥，点击「测试并连接」。测试使用真实 Pi SDK 向 OpenAI 发出一句测试文本，可能产生少量费用。服务返回成功后，在指定资料来源确认允许发送新到原文。部署需要 Node.js 22.19 或更高版本。首次缺少依赖时，管理员可直接在此页点击「下载并安装锁定组件」，完成后页面会自动检测模型。部署者也可在 `apps/workbench/pi-harness` 提前执行 `npm ci --ignore-scripts`。

站内密钥只保存于当前组织管理服务的进程内存。关掉网页后队列仍可工作，重启服务后该密钥失效。重新连接成功后，管理员可在相应来源点击「允许恢复整理」，从新的授权时间起处理；旧后台草稿和排队任务会被清除，已经转入议题的材料继续按议题管理。不同连接即使选择相同模型也不会继承旧授权。凭据不写入数据库、浏览器存储或用户的 Pi 配置，摘要会话禁用文件、终端和 MCP 工具。

独立 Pi 用户可在自己的 Pi 设置里登录并选择默认模型，再在站内重新检测。已运行并通过身份接口探测的本机 Pi Web 可从「本机 Pi 设置」打开。[可选的 Pi Web 启动器](../../scripts/打开Pi模型登录.cmd)

组织服务持续运行时，可关闭浏览器和 Pi Web 界面。后台处理启用后发生、且首次出现在当前授权范围内的版本。每条草稿显示摘要、可逐字核对的原句和有依据的待验证事项。管理员可以重试失败版本、打开原文或带入议题复核。关闭某来源的整理时清除其排队任务与后台草稿；主动转入议题的复核材料沿用议题权限和原文可用性检查。

## 实际读取和处理

- 两路独立每 60 秒轮询，浏览器打开时每 15 秒读取本机到件。腾讯会议在所选范围内读取云录制及可用的智能纪要。飞书读取指定群近 24 小时历史列表返回的纯文本、富文本内的文字及明确撤回。原文页显示上游提供的发送者标识和回复原消息标识。连接状态按类型统计未提取正文的文件、语音等消息，以及富文本中含图片等未读节点的消息数。群历史读取范围以列表实际返回为准，话题的嵌套回复需要另行读取。
- 飞书报告失败、卡住或明确的百分比下降时，词句规则可生成待核线索。录制建议限同一组织和议题，优先共同型号，其次共同配置词；并列或型号冲突时待人工选择。审核人可核对理由，改选录制、取消关联或从飞书原文手动提名。候选只进入草稿，需填写结论与条件后发布。真实群聊的漏检和误报率待试点评估。
- 普通成员可在组织讨论室或成员地图点消息的「提议复核」，填写理由后发到同一组织。审核人可用「归入议题」将原消息、编号和提议理由带入材料表单。成员提交的验证报告经审核后可沿用原判断并留下理由，或据此起草新版本。在组织议题库保存的新版草稿仅审核人可见，确认共享后成员和 Agent 才能读到；新版带回原报告定位并链接前版。
- 单份腾讯录制文件未生成、暂时读取失败或无权访问时，界面分别处理当次结果，并继续接收同批读取成功的文件。整路授权或连接失败时暂停显示该来源。连接设置同时显示历史记录中有多少条已过窗、未返回或需要重试。
- 原厂明确撤回或同一对象改版时，撤回对旧版本的依赖。飞书提供编辑时间时，改回相同正文也是新版本，迟到的旧编辑不能恢复被撤回的依据。缺少编辑时间的旧消息沿用内容指纹，可保留升级前的引用。自然过窗、窗口内缺失或暂时无法核验只保留收件标识、版本、时间和可用状态。界面停止展示原文及依赖内容，保留审核记录，同一版本重新获准读取后可恢复。窗口外删除通知、长期回补和已导出副本仍需单独处理。
- 只要本机服务在运行，即使管理者关闭浏览器，扫描也会把每个已取得的原厂版本、来源标识、首次到件时间和撤回标记写入组织数据库。“资料来源 → 收件记录”可分页回看；收件身份由组织、应用或操作者、指定会议或群共同确定。重启会重扫当前窗口、用现有版本去重，重新取得的正文沿用原来的收件时间。每次完整扫描和收件标记在同一事务中提交。若服务停得太久，两次成功扫描的窗口不再重叠，来源页可查看每段缺口的起止时间。首次接入以前的覆盖情况未知。单个文件待生成、授权失败和上游未返回正文仍分别报告。
- 收件记录只保存原厂标识、版本、时间和历史状态。服务重启后要重新取得原厂授权范围内的正文才能在工作台阅读；过窗或无权核实的记录仍可核对曾经到件的时间。原厂原文在当前服务内存中，本次人工处理使用管理者浏览器的标签页会话存储。共享版本和验证报告另存 SQLite。腾讯网页绑定使用原厂刷新令牌续期，静态配置的访问令牌由部署方更新。两路来源仍采用时间窗轮询；窗口外的正文、上游未返回的修改或删除没有完整性保证。日历上的位置取自原消息或录制时间，手工材料用提交时间判断可见性。
- 两个读取器的分页、范围过滤、无凭据和错误分支可用 `python -B -m unittest discover -s apps/workbench` 复验。测试使用接口响应样例，本次交付不含真实租户验收凭据。

[腾讯会议 OAuth 请求头](https://meeting.tencent.com/support/topic/511/) · [会议录制列表](https://meeting.tencent.com/support/topic/552/) · [智能纪要](https://cloud.tencent.com/document/product/1095/109458) · [飞书群历史](https://open.feishu.cn/document/uAjLw4CM/ukTMukTMukTM/reference/im-v1/message/list)


## 成员与 Agent

成员从[组织门户](http://127.0.0.1:18875/my/waveacross)登录，接受邀请、查看审核状态及获准组织的资料。工作台的发布操作按绑定的组织 UUID 归属；成员通过[组织地图](http://127.0.0.1:18875/my/waveacross/map)查看已共享的会议卡。

个人 Agent 在[组织研究](http://127.0.0.1:18875/my/waveacross/research)按成员关系申请只读授权。[MCP 配置](../mcp/README.md)。已发到个人设备的导出文件由持有人管理。整理模型与来源凭据由操作者单独配置。

## 可选的本机模型

地图选择「查共享判断」查询组织明确发布的判断。默认按词项返回当前版本。若管理员已在本机 Ollama 安装相应模型，启动 WaveAcross 前将 OM_OLLAMA_MODEL 设为该模型的本地名称。管理者原有 Ollama 路径调用回环地址 127.0.0.1:11434 的 /api/chat。回答会核验引用序号和当前组织的可见版本，模型不可用时显示检索结果及提示。[Ollama Chat](https://docs.ollama.com/api/chat) · [结构化输出](https://docs.ollama.com/capabilities/structured-outputs)

## 个人模型与自带 harness

启动本机组织工作台，选定一个组织，从地图顶部组织菜单打开「我的 Agent」并配置回答方式。OpenAI 或 Anthropic 的填写项是本人 API key 与该账号可用的模型 ID。「测试连接」仅发送公共测试短句。用于实际查询时，再明确允许发送本次问题和最多五条匹配的已发布判断、选摘及出处。密钥随该请求经本机服务发送给选定的官方接口。WaveAcross 不把密钥写入数据库或访问日志。检索无命中时不会产生模型请求。已经明确发送给目标服务的资料适用该服务的数据处理规则。[OpenAI Chat Completions](https://developers.openai.com/api/reference/resources/chat) · [Anthropic Messages](https://platform.claude.com/docs/en/api/messages)

**使用自己的 Pi**。先在本机 Pi 或 Pi Web 配置可用的模型与授权。Node.js 22.19 或以上版本可运行下列桥接程序。第二条命令的 `openai` 和模型 ID 换成本人 Pi 配置中的实际值。个人桥在独立终端显示一次性启动凭据，关闭后失效；若自行设置 `WA_PI_BRIDGE_TOKEN`，则沿用该 token。WaveAcross 中路径选个人 harness，模型 ID 填 `pi`，凭据填本次桥接 token。[Pi Web 本机模型配置](https://github.com/agegr/pi-web/tree/v0.26.0#configuration) · [Pi SDK](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/sdk.md)

```powershell
npm ci --prefix apps/workbench/pi-harness --ignore-scripts --no-audit --no-fund
npm --prefix apps/workbench/pi-harness start -- openai gpt-4.1-mini 8844
```

在另一个终端启动 WaveAcross。个人独占的本机部署可设置一个默认端口。此默认入口对本实例的每个已授权人员可见，实际调用还需桥的 token。

```powershell
$env:OM_HARNESS_PORT='8844'
python apps/workbench/server.py --open
```

**同一服务上的多个成员**。分别运行个人桥并选择不同端口，用下列账号绑定配置代替默认入口。先执行 `python apps/workbench/membership.py --org research list` 获取成员 ID。管理者 ID 为 `local-owner`。例中两个账号 ID 和组织键均需替换成自己的值。设置中的名称来自登记表，端口只由服务配置读取。org 省略时该成员在其已加入组织中均可使用此连接。

```powershell
Remove-Item Env:OM_HARNESS_PORT -ErrorAction SilentlyContinue
$env:OM_HARNESSES='[{"id":"lin-pi","label":"林的 Pi","port":8844,"actor":"account-A","org":"research"},{"id":"zhou-agent","label":"周的 Agent","port":8845,"actor":"account-B","org":"research"}]'
python apps/workbench/server.py --open
```

自带程序若已提供 `POST /v1/chat/completions`，可登记为独立回环端口并使用该程序的模型 ID 与个人 bearer。它会收到 system、user 两条消息，回答正文应为含有 `answer` 和可核对的 `citations` 的 JSON 对象。Pi 桥实际运行官方编码 Agent SDK，复用其个人模型与登录，每问启用独立内存会话，关闭项目指令、文件工具、命令工具和扩展。成员电脑与组织服务不在同一台机器时，可使用管理员按成员分配的 [OpenSSH 远程转发](pi-harness/remote.md)，接入仍由已登记的组织端回环端口完成。个人 Pi Web 主动读取已准许的 WaveAcross 资料另有[只读 MCP](../mcp/README.md)。

**复现接入测试**。安装上述可选 Pi 依赖后，运行 `python -B apps/workbench/pi-harness/check.py`。它启动两个真实 Pi SDK bridge，并以隔离的流式模型响应验证账号、组织、不同端口、引用和密钥边界。已有独立 npm 安装目录可作为脚本的第一个参数传入。OpenAI 和 Anthropic 协议单测检查固定官方地址、凭据头、请求体和响应解析，未使用真实付费账号。
