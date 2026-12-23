# 危机联动委员会解决方案（1920 希土战争）

[![CI](https://github.com/Trajan-by/crisis-linked-committee-solution-1920/actions/workflows/ci.yml/badge.svg)](https://github.com/Trajan-by/crisis-linked-committee-solution-1920/actions/workflows/ci.yml)
[![Release](https://img.shields.io/badge/release-v1.0.0-blue)](https://github.com/Trajan-by/crisis-linked-committee-solution-1920/releases/tag/v1.0.0)
[![License](https://img.shields.io/badge/license-MIT-green)](LICENSE)
[![Node](https://img.shields.io/badge/node-%3E%3D20-339933)](package.json)

依据《1920 年希土战争历史联动委员会议事规则（定稿）》一百五十条实现的**会议主持与议事规则模拟软件**。
一台电脑、一块投影，主席从头到尾把一场会走完并全程留痕。零依赖 Node.js 本地服务，浏览器打开即用。

![主持台界面预览](docs/assets/preview-console.png)

> 预览图为使用内置示例名册的演示状态，不含任何个人真实信息。

---

## 功能

- **主持台三栏工作区**：议程 / 发言名单与计时 / 点名三态，一屏操作，不用来回切页
- **流程推进**：点名 → 议程公布 → 口头质询 → 事务审议 → 表决 → 休会
- **点名与法定**：缺席 / 出席 / 出席并投票三态，法定人数 2/3；程序性表决按人数、实质性表决按总票权
- **发言名单**：队列排序、点名发言、单人计时、让渡（含让渡对象记录）
- **动议**：自研议事规则动议 + 模联通用动议共 26 种，按第四十条八级顺序排队，通过条件按第 39 条表自动计算（非整数向上取整）
- **表决**：口头/唱名计票、逐人或批量记录、赞成/反对/弃权权重、弃权限制（第 60 条）、结果自动判定并公示
- **议案与修正案**：提交 → 审核分发 → 正式磋商 → 逐条审议 → 修正案（再修正案优先、第 51 条）→ 分段表决 → 最终表决 → 批准
- **内阁模式**：内阁会议、待议事项、决议、大臣任免（2/3 双方案、阁首批准）
- **会议文件流**：提交 → 核准 → 分发 → 归档
- **投影大屏**：新标签页只读大屏，同步流程、出席、倒计时、发言名单与票数
- **规则全文**：内置 150 条规则，可按条号/关键词搜索
- **工程细节**：撤销（Ctrl+Z）、自动备份（保留 20 份）、手动存档/读档、计时提示音、三套主题、侧栏折叠
- **零依赖**：只用 Node.js 内置模块，无 `npm install` 步骤

> 说明：本项目面向「一位主持人 + 一块投影」的主持软件模型，不做多席位登录与身份隔离；
> 信息流转类模块（指令、情报、新闻等）未进入界面，服务端 API 保留。

---

## 安装 / 更新 / 卸载

**环境要求**：Node.js >= 20（见 `package.json` 的 `engines`），任意现代浏览器。无需数据库，无需外网。

```bash
# 安装（获取源码）
git clone https://github.com/Trajan-by/crisis-linked-committee-solution-1920.git
cd crisis-linked-committee-solution-1920

# 启动
node server.js            # 或 npm start
```

Windows 用户也可以双击 `start.bat`。服务默认监听 `0.0.0.0:8741`，终端会打印本机与局域网地址（投影用局域网地址）。

```bash
# 更新
git pull

# 卸载
# 删除项目目录即可；会议数据在项目内 data/ 目录（若改过 DATA_DIR 则删除对应目录）
```

**环境变量**（可选）：

| 变量 | 默认值 | 说明 |
|---|---|---|
| `PORT` | `8741` | HTTP 端口 |
| `HOST` | `0.0.0.0` | 监听地址 |
| `DATA_DIR` | `./data` | 状态与存档目录 |
| `STATE_FILE` | `<DATA_DIR>/state.json` | 状态文件路径（测试隔离用） |

**其它用法**：

```bash
npm run build:single   # 生成单文件版 dist/1920主持台.html（数据存浏览器 localStorage）
npm run export:rules   # 从 rules-text.js 导出 docs/议事规则.md
```

---

## 界面结构

```
顶栏  委员会名 · 会场切换(英/法/希/土) · 计时 · 时间轴 · 议会|政府 · 撤销 / 投影 / 提示 / 侧栏折叠
左栏  主席台 5 项 + 会务 4 项 + 会场详情 + 投影
页内  状态条（开会中 · 出席 · 法定 · 总票权）→ 流程条 → 工作区
```

**主席台（议会模式）**

| 面板 | 快捷键 | 作用 |
|---|---|---|
| 发言名单 | 1 | 排发言顺序、点名发言、单人计时、让渡 |
| 动议 | 2 | 待处理动议队列（第四十条排序）、提出动议、提出即发起表决 |
| 点名 | 3 | 缺席 / 出席 / 出席并投票 三态，议程，流程推进 |
| 表决 | 4 | 进行中表决（含唱名计票）、全部表决记录、票仓调整 |
| 起草 | 5 | 决议草案工作台：逐条审议、修正案、最终文本 |

**政府模式（顶栏切「政府」）**：内阁会议、决定与任免、决议起草。

**快捷键**：`1–5` 切面板，`空格` 下一位发言，`回车` 结束当前表决，`Ctrl+Z` 撤销上一次操作；焦点在输入框或按钮上时不拦截。

**会议流程**：宣布开会 → 点名（法定 2/3）→ 公布议程 → 口头质询 → 提出动议 → 表决 → 通过后安排发言顺序 → 点名第一位开始计时 → 辩论/磋商 → 议案磋商 → 逐条审议 → 修正案 → 最终表决 → 批准。
动议通过后不会立刻计时，必须先把发言顺序排好，主席点到第一位才起表。

---

## 规则落实

| 条号 | 内容 | 状态 |
|---|---|---|
| 15–20 | 时间轴、会期、回合、时间跳跃 | ✔ |
| 29 | 点名、法定人数 2/3 | ✔ |
| 30 | 质询 + 仅一次补充质询 | ✔ 强制 |
| 32 | 主持/自由辩论、发言名单、让渡 | ✔ |
| 39 | 通过条件表，非整数向上取整 | ✔ |
| 40 | 多项动议按八级顺序处理 | ✔ 自动排序 |
| 43–44 | 议案提交、审核分发、正式磋商 | ✔ |
| 46 | 逐条宣读、提案人回应 | ✔ |
| 47–48 | 修正案、异议置括号待定 | ✔ 强制 |
| 48/54 | 有待定时禁止终表、禁止确认最终文本 | ✔ 强制 |
| 51 | 再修正案优先、同事项按先后 | ✔ 标记 |
| 52 | 分段表决、全段否决即未通过 | ✔ |
| 58 | 程序性按人数、实质性按总票权 | ✔ |
| 59 | 缺席票权仍计入总票权 | ✔ |
| 60 | 出席并投票者不得弃权 | ✔ 强制 |
| 72 | 大臣任免 2/3 或 阁首+过半 | ✔ |
| 76/85 | 待议事项分类、决议须阁首批准 | ✔ |
| 140–141 | 问题裁决、学团复核 | ✔ |
| 145 | 纪律措施留痕 | ✔ |

**仅记录不强制**：第四十五条（介绍提案人）、第五十一条（三）（前项通过致后项失效）、第八十五条（须「所有」相关部门同意）、第七十七条（跨部门由阁首与阁指共同裁定）。

**名册**：粘贴导入、单条增删改；席位标注 議員 / 官员。议员享表决权；官员可列席发言但无表决权。
议员票权 = 该党席位 ÷ 该党议员数；议会总票权 = 各党席位之和（示例数据：英国 587 / 法国 613，含主席团代管票）。
名册为示例数据，可在界面「名册」面板替换；后端亦可配置 `DATA_DIR` 指向自定义数据。

**数据**：全部状态存 `data/state.json`，每 400ms 落盘（防抖）。备份 = 复制该文件；恢复出厂 = 删除后重启。

---

## 开发与测试

零依赖测试，使用 Node 内置 `node:test`：

```bash
npm run check   # 语法、package.json 字段、JSON/YAML、静态引用、命令/视图/CSS 引用
npm test        # 22 项测试：规则引擎、HTTP 服务与持久化、静态资源与窄屏/无外链、生命周期与卸载清理
node --test test/rules.test.js test/server.test.js test/static.test.js test/lifecycle.test.js
```

CI 见 `.github/workflows/ci.yml`：Node 20 / 22 矩阵运行 `npm run check` 与 `npm test`。

项目结构：

```
server.js         零依赖 HTTP 服务 + 状态机 + 全部命令处理器 + 持久化/撤销/备份/存档
public/           前端 SPA（原生 JS，无构建步骤）
  core-rules.js   议事规则数据：会场、动议表、表决判定、文件类型、角色、示例席位
  rules-text.js   150 条规则全文（由 tools/build-rules.js.py 生成）
  app.js          路由、顶栏、侧栏、弹窗、表单、事件委托
  views-*.js      各面板视图
  style.css       白底毛玻璃主题与响应式
  seed-real.js    示例名册
docs/             使用手册（PDF/DOCX/HTML）、议事规则独立文本、架构参考、预览图
test/             node:test 测试
tools/            检查脚本、规则导出、单文件构建、自检工具
```

构建/维护脚本（可选）：`tools/selfcheck.js`、`tools/check-refs.js`、`tools/check-css.js`、`tools/render-smoke.js` 等。

---

## 参与贡献

欢迎提交 Issue 与 Pull Request。提交前请先读 [CONTRIBUTING.md](CONTRIBUTING.md) 与 [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md)，
并确保 `npm run check` 与 `npm test` 通过。安全问题请按 [SECURITY.md](SECURITY.md) 私下报告，不要公开发 Issue。

变更记录见 [CHANGELOG.md](CHANGELOG.md)，格式遵循 Keep a Changelog 与 SemVer。

## License

[MIT](LICENSE) © Trajan-by

---

## English Summary

A zero-dependency Node.js chair console for simulating the 1920 Greco-Turkish War historical linkage committee,
faithful to its 150-article rules of procedure. One operator, one projector, no login or seat registration.
It covers roll-call and quorum (2/3), agenda, speaking list with timer and yields, 26 motion types ordered by article 40,
procedural vs. substantive voting weighted by party seats, bills and amendments (article 51), cabinet meetings,
meeting-document flow, a read-only projector screen, full-text rule search, undo, autosave/checkpoints, and three themes.
Node >= 20; zero runtime dependencies; tests use the built-in `node:test` runner (`npm test`, `npm run check`). MIT licensed.
