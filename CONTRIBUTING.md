# 参与贡献

感谢你愿意改进「危机联动委员会解决方案（1920 希土战争）」。

## 先看这些

- **本项目定位**：给会议主席使用的本地会议主持与议事规则模拟软件，不是多席位登录系统，也不处理情报/新闻等信息流（服务端保留相关 API，但界面未接入）。
- **保持零依赖**：运行时只使用 Node.js 内置模块；测试使用内置 `node:test`。不要引入第三方依赖。
- **向后兼容**：不要破坏 `data/state.json` 已有结构；状态以 `rev` 递增。删除或改名命令前请在 issue 中说明。

## 开发环境

- Node.js 20 或 22（最低 20）
- 任意现代浏览器

本项目没有构建步骤，也没有 `npm install` 依赖：

```bash
git clone https://github.com/Trajan-by/crisis-linked-committee-solution-1920.git
cd crisis-linked-committee-solution-1920
npm start          # http://127.0.0.1:8741
```

指定端口：`PORT=9000 node server.js`（Windows PowerShell：`$env:PORT=9000; node server.js`）。

数据目录默认是项目下的 `data/`；测试或临时会话可用 `DATA_DIR=/tmp/committee-data node server.js`。

## 修改与验证

```bash
npm run check      # 语法检查、package 文件/exports 校验、静态引用与 CSS 检查
npm test           # 零依赖测试（规则、服务端 API、持久化、静态资源、窄屏与清理）
```

变更界面前建议在真实浏览器里检查：

- 1280 宽及以上：主席台三栏布局
- 900 宽以下：侧栏折叠与单栏布局
- 投影大屏 `#/display` 只读视图

如果改动公共规则/种子数据，请同时更新 `docs/议事规则.md`（`npm run export:rules`）与测试中的断言。

## 提交规范

- 小而专注的提交；提交信息用祈使句（例如 `fix: 修正动议排序`、`docs: 补充英文摘要`）。
- 不要提交 `data/`、`dist/`、`shots/`、`*.zip` 或任何本地日志、截图临时文件。
- 如修改 UI 并更新了预览图，请确保截图已脱敏（无个人姓名、无个人路径）。

## Pull Request

1. 从 `main` 切分支。
2. 说明动机、行为变化与验证方式（`npm run check`、`npm test` 结果）。
3. 界面变更附截图；API/数据变更说明兼容性。
4. 确认没有提交临时文件。

## 报告问题

- 普通 bug / 新功能建议：使用 [issue 模板](https://github.com/Trajan-by/crisis-linked-committee-solution-1920/issues/new/choose)。
- 安全问题：请按 [SECURITY.md](SECURITY.md) 私下报告，不要开公开 issue。

参与本项目即表示你同意遵守 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)。
