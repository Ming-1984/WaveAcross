# Contributing to WaveAcross

修复一个问题时，请说明从哪个入口进入、组织身份、预期结果和实际结果。地图问题附上视口大小和浏览器。测试会议、聊天原文和账号数据请使用自行构造的样例。

## 本地开发

使用 Python 3.12。在虚拟环境中从仓库根目录运行：

```sh
python -m pip install -r demo/live/requirements-test.txt
python -m unittest discover -s demo/live -p "test_*.py"
python demo/web/build.py --check
```

修改地图时编辑 `demo/web/`。运行 `python demo/web/build.py --sync-brand`，将源码和更新的 `demo/index.html` 一起提交。修改对话组件依赖时，根据[锁文件构建说明](demo/web/components/README.md)重建分发包和声明。修改组织权限时，用[隔离的 Odoo 验收流程](demo/odoo/README.md)检查至少两个组织以及撤权后的访问。

## 提交改动

1. 从 `main` 建立分支。涉及新增权限、来源或公开 API 时，请在 issue 或 PR 写清谁将获得哪些数据。
2. 在 PR 中描述用户可观察到的变化，列出实际运行的验证。界面变更附测试数据的桌面或小屏截图。
3. 等待构建和测试完成。生产数据、密钥、模型权重及本机导出存放在自己的工作目录。

发现可能泄露资料的问题，请使用[私密报告流程](SECURITY.md)。
