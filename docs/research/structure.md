# 1,000 个开源项目的目录与自动化入口

[逐仓库记录](structure-1000.csv) · [样本及提交](readme-1000.csv) · [WaveAcross 架构](../architecture.md)

沿用 README 调研的 20 类项目，共 1,000 个不同仓库、1,000 个不同提交。按原提交通过 GitHub GraphQL 读取根树、`docs` 和 `.github/workflows`，全部取回根树。样本按产品相关性选择。目录名只能反映代码放在哪里，无法据此评定质量或测试覆盖率。

| 根目录或指定路径 | 命中仓库 |
| --- | ---: |
| `.github/workflows` 至少有一个 YAML 文件 | 830 |
| `doc` 或 `docs` | 576 |
| `CONTRIBUTING.md` | 535 |
| `scripts` 或 `tools` | 493 |
| `test`、`tests`、`integration` 或 `e2e` | 459 |
| `.editorconfig` | 221 |
| `examples` | 192 |
| `apps`、`packages` 或 `services` | 186 |
| 根目录 Compose 文件 | 158 |
| `apps` | 72 |
| `demo` | 18 |

## 取舍

| 参照 | WaveAcross 的处理 |
| --- | --- |
| [Immich](https://github.com/immich-app/immich/tree/9fb8ce76f51f86d7d84e876dc7628e8fc3f00278) 将 web、server、e2e 和 docker 分开 | 地图、工作台、门户和 MCP 各有运行入口。跨进程验收移至 tests，Compose 留在唯一使用它的 Odoo 目录。 |
| [Zulip](https://github.com/zulip/zulip/tree/e23236c399c4e521c7db27f5ae588aa210159014) 分开维护 web、scripts、tools 和 docs | Windows 快捷命令归入 scripts。构建脚本与所处理的应用一起维护。 |
| [Jitsi Meet](https://github.com/jitsi/jitsi-meet/tree/4e71bbc5ab578931ce6eac9ef471a9069b8b05af) 提供独立 tests 和 npm 锁文件 | 用独立的 Playwright 清单复现浏览器测试。地图用户无需安装测试依赖。 |
| [Nextcloud](https://github.com/nextcloud/server/tree/2ef9ffcc88d8775c0bac42de667c9aa320a8e486) 保留应用目录和独立测试目录 | 按 [Odoo 上游结构](https://github.com/odoo/odoo) 保留插件清单、视图、访问规则和原生测试。 |
| [Grafana](https://github.com/grafana/grafana/tree/5332f15bae226696ddd1ee871fbde521b9603212) 有 apps、packages 和独立工具目录 | 只采用 apps 分组。四个入口没有独立发布共享包的需求，沿用 Python、npm 和 Compose。 |

## 核对方式

CSV 的 `tree` 指向同一提交。`directories` 只记录根目录中与应用、服务、文档、工具、测试、品牌、示例和部署有关的固定名称。`files` 只记录根级依赖清单、锁文件、构建和维护文件。两列以空格分隔，按名称区分大小写，每组统计在同一仓库内去重。

`docs_entries` 是 `docs` 下直接条目数。`workflows` 是 `.github/workflows` 下以 `.yml` 或 `.yaml` 结尾的普通文件数。缺少目录按零计。Compose 文件统计 `compose.yaml`、`compose.yml`、`docker-compose.yaml` 和 `docker-compose.yml`。嵌套目录、独立文档站、外部 CI 和组织级默认配置不计入。
