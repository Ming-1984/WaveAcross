# 让个人 Agent 查询 WaveAcross

WaveAcross 提供两个 stdio MCP 服务。[组织服务](odoo_server.py)在每次查询时检查当前成员权限，读取已发布的议题和共享摘录。[快照服务](server.py)读取用户导出的本地文件。 [项目首页](../../README.zh-CN.md)

服务端需要 Python 3.11 或更高版本。升级后在 MCP 客户端实际使用的 Python 环境运行 `python -m pip install -r apps/mcp/requirements.txt`，再重启服务。两个入口使用 [MCP Python SDK 2.4.1](https://pypi.org/project/mcp/2.4.1/) 的 `MCPServer`，沿用现有工具名、stdio 参数和资源地址。

## 查询组织资料

正式成员在「组织研究 → 个人 Agent 授权」生成有效期为 24 小时的凭据。在 MCP 客户端中选择已安装下列依赖的 Python，将 `apps/mcp/odoo_server.py` 的绝对路径作为参数，并设置 `OM_ODOO_MEMBERSHIP` 和 `OM_ODOO_AGENT_TOKEN`。默认端口为 18875，可通过 `OM_ODOO_PORT` 修改。成员退组、撤销或轮换凭据后，旧凭据即失效。撤下议题后，组织服务停止提供其所有版本。[部署与验收](../odoo/README.md)

| 正式成员工具 | 读到的内容 |
|---|---|
| `list_my_updates(after)` | 按议题返回当前待本人回应的邀请数量，打开链接可在门户查看邀请人并回应。工具同时返回已采用本人成果的版本和证据变化。授权待核建议详情后，第一页的 `review_candidates` 最多返回三条建议，包含议题、版本、关联原因、消息时间和原文链接。私人纪要仅返回数量和收件箱入口。 |
| `list_published_research(after)` | 当前结论、适用条件、版本、下一次验证及组织门户链接。用 `next` 续页；`bound` 区分未接库和零发布。 |
| `search_topics(query, after)` | 检索当前题名、判断和适用条件。多个词以空格分隔，需全部命中。只返回题名、版本、标识和链接。 |
| `get_topic(topic, version, before, compare, compare_from)` | 指定发布版、变更说明、已核准选摘和版本索引。省略版本取最新版，`next_before` 用于续读更早版本。 |
| `get_evidence(topic, version)` | 返回该版选摘、来源名称及原文定位。已关联账本的条目有 `source_status`，只有 `observed` 状态返回账本摘录的正文、名称和原文位置。其他状态下这三个字段为空，序号不变。手工或历史摘录可能没有状态。 |

例如，问「彗星接力现在能拍多久？下一步查什么？」。先用 `search_topics(query="彗星 接力")` 找到议题，再用返回的 `topic` 调用 `get_topic(topic, compare=true)`。默认读最新发布版。可传 `version` 固定到某一版。`comparison.fields` 列出与上一版不同的判断、条件和下一次验证。对照两版的 `needs_review` 和原文后再引用。`comparison` 为 `null` 表示没有可对比的前一版，空字段列表表示三项均未变化。

个人 Agent 可以记下读过的版本号。上次读到 v1，再次打开议题时调用 `get_topic(topic=..., compare_from=1)`，可直接比较 v1 与当前发布版的判断、条件及下一次验证。如果返回的版本仍为 1，说明尚无新版，引用应以本次返回的可见状态为准。当前版本更高但 `comparison` 为空，表示原版本无法读取。指定的起始版本晚于目标版本时，请核对议题和版本号。

在线搜索在 MCP 进程里筛选门户返回的授权目录。每次读到首个有匹配的页面或最多三页。即便结果为空，只要 `next` 有值，就以相同查询和新的 `after` 继续。没有匹配时不要把不相关的判断当作答案。网页和 MCP 共用版本对比规则。升级门户和客户端后才能请求对比。

当成员问“有什么新资料与我有关”，调用 `list_my_updates`。成员追问当前状态时应再次调用，邀请可能已被回应或撤回。返回 403 表示授权不可用。建议中的 `assigned_verification` 表示成员认领了该版本的验证任务，`watched_version` 表示成员关注了该版本。建议仍待核对，成员可以在门户打开 `href` 查看当前原文。原文撤回、版本失效或本人忽略后，下一次查询会移除该建议。旧动态密钥仍返回待核数量，需要成员在门户勾选新范围并更换授权才能读取建议详情。

### 用 Pi 连接本机组织

1. 完成下方安装，打开本机组织研究页，在「个人 Agent 授权」中生成密钥。展开「用本机 Pi 连接此组织」。
2. 按页面给出的变量名，将密钥放入本次会话的环境。PowerShell 7 可用 `$env:WA_AGENT_18875_1 = Read-Host -MaskInput`，替换变量名，在提示后输入密钥。不要把密钥写入命令或项目文件。
3. 在 WaveAcross 根目录激活安装了 MCP 的 Python 环境，运行页面给出的 `pi mcp add --local` 命令。从同一个终端和目录启动 Pi。检查项目信任提示和 `/mcp` 列出的只读工具。若已打开 Pi，更新变量后需重新启动。

命令使用 [Pi 原生 MCP](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/mcp.md) 的环境变量引用。每个端口和成员关系使用不同名称。项目配置保存在 `.pi/mcp.json`。只在信任的项目中启用，客户端和模型可能读取返回的材料。门户撤销授权会阻止后续读取，已经收到的材料仍受客户端留存策略约束。

旧版只读密钥仍可读列表。读取版本详情和摘录需成员在门户查看新范围并更换凭据。验证报告的提交与复核通过个人登录后的网页办理。

## 安装

```powershell
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r apps/mcp/requirements.txt
```

## 接入个人知识

在工作区的「我的 Agent → 连接可见资料快照」下载可见范围的 JSON。成员地图通过顶部组织菜单打开「我的 Agent」，可导出当前组织已发布的判断与获准摘录。支持 stdio 的客户端指定虚拟环境的 Python，按下列顺序设置参数，将第二项换成自己导出的实际路径。

```json
{
  "mcpServers": {
    "openminutes-knowledge": {
      "command": "C:/path/to/WaveAcross/.venv/Scripts/python.exe",
      "args": ["C:/path/to/WaveAcross/apps/mcp/server.py", "C:/path/to/my-snapshot.json"]
    }
  }
}
```

### 试读彗星观测记录

在上方配置里，把第二个参数换成 [example-studio.json](example-studio.json) 的绝对路径。它包含[官网演示](https://ming-1984.github.io/WaveAcross/zh.html#product)的虚构资料，可直接交给个人 Agent 查阅，无需登录组织。

> 智利只有 8 小时的观测窗口。两支团队怎样拍满 12 小时？请给我最初的计划和最后的观测日志。

用 `search_topics` 搜索「彗星」，再用 `get_topic` 读取 `comet`。分别把返回的两个证据 ID 交给 `get_evidence`，即可打开两条原文。两地从 10:30 到 11:00 同时拍摄，这半小时只计一次。

### 快照与分页

五个工具为 list_meetings、search_topics、get_topic、get_evidence、list_changes。查议题时先用标题搜索，再按结果 ID 读取版本和依据。get_topic 同时提供文字与结构化结果，声明 ui://openminutes/topic.html 资源，支持 MCP Apps 的宿主可以显示内联卡片，展开查看适用条件和下一次验证。

新导出含 UTC 生成时间 `generated_at`、范围标识 `scope_id`、成员和范围名称。范围标识供同一工作区按成员和可见组织集合核对，权限由导出时的工作区决定。结果中的 `snapshot.kind = "static_export"` 表示静态副本。各工具读取当前文件，其中 `snapshot_id` 标识这份文件内容。支持资源的客户端也可读取 `waveacross://snapshot/info`。生成时间和范围标识在旧文件中可能是 `null`，表示未知。示例快照省略了这两项。若原文被撤回或修改，需重新导出文件。

在 Pi 及其他宿主中，推荐调用 `list_meetings({"limit":50})` 分页读取。结果保留原有 `result` 数组，另有 `snapshot`、`has_more` 和 `next_cursor`。若 `has_more` 为真，将 `next_cursor` 原样作为下一次的 `cursor`，保持相同的状态筛选。只传游标时每页 50 条，显式指定的上限为 200 条。换发文件后从第一页重新读取。已有客户端不传分页参数时仍逐条返回全部匹配会议。

查议题时先看 `publication_status`。`pending` 表示待首次发布，`published` 表示有可以引用的当前版本，`withdrawn` 表示可见发布记录已经撤回。待发布和已撤回结果保留题目与下一次验证，当前判断字段为空。读取旧文件时按其中的版本号与撤回记录辨别。旧版本信息不足，或导出时已发布判断的依赖来源暂时无法核验且没有其他可引用的版本，状态为 `unknown`。

### 在 Pi 里查到讨论原文

Pi Coding Agent 1.12.0 自带 MCP。把上面的服务项加入受信任项目的 `.pi/mcp.json`，保留文件中已有的其他服务。在该项目目录运行 `pi mcp list` 确认连接。若 Pi 已打开，输入 `/reload` 后用 `/mcp` 检查工具。随后可以问「找出涉及内存的议题、当前结论和原文位置」。这条路径由本机 Pi 启动 Python 服务，只让它读取指定的成员快照。把查询内容交给哪个模型由 Pi 客户端的配置决定。[Pi 官方 MCP 文档](https://github.com/earendil-works/pi/blob/v1.12.0/packages/coding-agent/docs/mcp.md)

需要社区扩展功能的 Pi 用户也可以用 `pi-mcp-adapter` 7.0.1。它能读取同一份 Pi 配置，通过 `mcp` 搜索工具、读取议题和摘录。加载此扩展会在对应的 Pi 设置中关闭内置 MCP。原生 Pi 能交付文字与链接，官方文档说明它会略去交互卡片资源。社区扩展支持打开 MCP Apps，本项目这次验收的范围是工具输出与出处。[Pi 扩展目录](https://pi.dev/packages/pi-mcp-adapter) · [扩展文档](https://github.com/nicobailon/pi-mcp-adapter)

**复现已测链路**。在项目根目录完成上面的 Python 安装后，以下命令用 Node.js 22.19 或以上版本将两个宿主包安装在独立的临时目录，并运行同一组断言。每条路线使用全新的 Pi 配置、内存会话和本地工具调用样本，关闭启动联网与卡片弹窗，无需模型密钥。

```powershell
$piQa = Join-Path ([IO.Path]::GetTempPath()) ("waveacross-pi-qa-" + [Guid]::NewGuid().ToString("N"))
npm install --prefix "$piQa" --ignore-scripts --no-audit --no-fund @earendil-works/pi-coding-agent@1.12.0 pi-mcp-adapter@7.0.1
node tests/integration/pi-mcp.mjs "$piQa" ".venv/Scripts/python.exe"
```

两条路线都从同一个快照读取一场筹备会、两次发布和两条出处，逐字核对官网引文。分页测试只在临时副本中补足到五场会议，按三场和两场续页。测试同时检查旧快照缺少生成时间、范围标识的情况，以及不可见 ID 返回 `available: false`。[Pi 验收脚本](../../tests/integration/pi-mcp.mjs)

另用安装 MCP 的 Python 运行 `tests/integration/snapshot-mcp.py`，会创建 1,000 场临时会议并启动同一只读服务。实测每页 50 场，共 20 页，顺序与输入一致且没有重复。测试同时检查范围标识、状态筛选、200 条上限和换发文件后的旧游标。[分页验收脚本](../../tests/integration/snapshot-mcp.py)

### 使用个人电脑上的 Pi Web

Pi Web 是独立的个人 Agent 工作台。已有使用者可以在自己的 Pi Web 里使用上面的成员快照。启动本地 Pi Web，打开 Settings → MCP，点选已配置的 `openminutes-knowledge`，再点 Test connection。连接成功后可以逐项查看工具名称、说明和只读标记。服务名取决于配置中的键。项目级配置需要先选择相应项目并信任其目录。[Pi Web](https://github.com/agegr/pi-web)

本机已使用 `@agegr/pi-web@0.26.0` 独立启动工作台，在临时 Pi 配置中登记名为 `waveacross` 的快照服务。Chrome 打开首页并进入 MCP 面板，`GET /api/mcp` 找到该服务。点击 Test connection 后，`POST /api/mcp/test` 通过 stdio 连到 Python 服务，返回 `connected` 和 5 个具名工具。界面逐项显示 read-only，含 `get_evidence`。这一标记来自快照服务声明的 MCP 标准 `readOnlyHint`。Pi Web 能同时管理本机文件、会话和模型密钥，WaveAcross 对接时仅提供成员主动导出的快照。此次未在 Pi Web 调用在线模型。[Pi Web 的连接测试](https://github.com/agegr/pi-web/blob/v0.26.0/app/api/mcp/test/route.ts) · [Pi Web 配置与权限](https://github.com/agegr/pi-web#configuration)
