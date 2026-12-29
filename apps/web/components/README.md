# 会议地图的离线界面组件

离线工作区将地图的消息列表、输入框和工作区表单打包进 `apps/web/index.html`。使用已构建的页面无需安装 Node.js。修改页面后，在仓库根目录运行 `python apps/web/build.py --sync-brand`，再用 `python apps/web/build.py --check` 校验产物。 [项目首页](../../../README.zh-CN.md)

## 成员地图的 Pi 会话

启用组织模型后，成员在地图输入框直接提问。Pi 的 OpenAI Completions 提供方解析本地 Ollama 返回的 SSE 事件并交由 Agent 执行只读工具。[会话入口](pi-session.js) 直接使用 `@earendil-works/pi-agent-core` 和 `@earendil-works/pi-ai` 1.12.0，按需加载 Odoo 的 `static/lib/pi-session.js`。构建脚本将这份模块与离线消息组件分开打包，并分别写入依赖声明。Pi 1.12.0 的 MIT 许可取自[固定版本](https://github.com/earendil-works/pi/blob/v1.12.0/LICENSE)。[查询和权限路径](../../../docs/architecture.md#asking-pi-about-a-published-finding)

## 字幕时间

离线版和本机工作台从 [Vidstack Captions](https://github.com/vidstack/captions) 0.0.18 只打包 `parseVTTTimestamp`。SRT 的小数逗号在解析前转换，引用保留原始时间和行号。成员地图不加载这个文件。Teams 同步在服务端使用 webvtt-py。

## 更新组件包

在本目录安装锁文件中的依赖并重新生成 `../vendor/chat-ui.js`、`../vendor/caption-time.js`、`../vendor/pico.css` 和第三方声明，再从仓库根目录运行上述 Python 构建。

```powershell
npm ci --ignore-scripts
node bundle.mjs
```

* `pi/message-renderer-registry.js` 和 `pi/MessageList.js` 是已发布的 `@earendil-works/pi-web-ui@0.75.3` 中 `dist/components/` 下的原文件。更新时从明确版本的 npm 发布包提取对应文件，并核对仓库许可证。两份文件的 SHA-256 按上述顺序分别为 `e7461e5e44d04686956f93c7b69924febf46d66d8a8e717aa807167fa3e7da5f` 和 `e3c997e90dc2ed421cf70671422414abbfdace0164acaef41703141b4ad3a634`。[固定版本的源码](https://github.com/earendil-works/pi/tree/v0.75.3/packages/web-ui/src/components)
* `chat.js` 直接把地图、讨论室和共享判断的消息数组传给 Pi MessageList。注册表将消息交给 Vaadin，Lit 只更新变化的部分。提问、姓名和状态是纯文本。引用卡片与操作按钮由应用转义生成。Markdown 输入以纯文本进入解析器，链接、图片和内嵌 HTML 均留作文本。可操作的引用由业务层单独提供。复用相同消息节点以便刷新时保留焦点和文字选区。
* 地图输入区挂载 `@vaadin/message-input@25.4.1`，以其 textarea 和 button 槽承载原生表单控件。异步查询后草稿按当前接收范围恢复，中文输入法选词和手机换行保留。[Vaadin Message Input](https://vaadin.com/docs/latest/components/message-input)
* 地图输入区复用 agegr/pi-web v0.26.0 的原版 `composer-textarea.ts` 和 `markdown-list-continuation.ts`。前者控制输入区高度和光标滚动，后者处理换行时的列表续写，包括中文编号。MIT 许可随离线产物分发。[输入框源码](https://github.com/agegr/pi-web/blob/953695b11ab5c0b2d9a63eaf6378156ba10b3879/lib/composer-textarea.ts) · [列表续写源码](https://github.com/agegr/pi-web/blob/953695b11ab5c0b2d9a63eaf6378156ba10b3879/lib/markdown-list-continuation.ts)
* “个人模型与 Agent”使用 Vaadin Password Field 25.4.1 输入凭据，使用 Pico 与原生 dialog、select 和 checkbox 选择模型、测试和授权。来源列表用 Pico 与 details/summary 展示渠道、同步状态和配置。可访问的组织、材料和收件状态来自 WaveAcross。[Password Field](https://vaadin.com/docs/latest/components/password-field) · [Pico Dialog](https://picocss.com/docs/modal) · [Pico Accordion](https://picocss.com/docs/accordion)
* [Pi 主仓库已移除旧 Web UI](https://github.com/earendil-works/pi/commit/b141e1fa2460868686ffd19c5d4ced743eee6c24)，这里维护的两个固定文件没有自动升级渠道。独立的 Pi Web 含工作目录和命令执行能力，由用户在自己的服务中打开。工作区的“Agent 与 MCP”可为已导出的快照生成上游能导入的连接配置。使用自己的 Harness 回答当前组织问题是另一条入口，需要部署者为成员登记模型桥，并由成员授权发送命中的摘录。[上游 Pi Web](https://github.com/agegr/pi-web) · [WaveAcross MCP 与个人客户端](../../mcp/README.md)
* 构建使用 Vaadin 包内自带的停用开发统计模块。Pico 使用 jade conditional 发布文件；Python 构建在 `.pico` 范围内应用其根样式与控件样式，保护旧版地图和时间线的布局。Pico 2.1.1 为上游最终发行版。[Pico 版本状态](https://picocss.com/docs/maintenance)
* 使用 Playwright Core 和本机 Chrome 执行 `node tests/browser/chat-components.cjs` 与 `node tests/browser/entry.cjs`，覆盖真实的组件挂载、引用返回、桌面与小屏和无外部请求。设置 `WA_COMPONENT_SHOTS` 可以导出桌面与手机截图。
