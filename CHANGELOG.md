# Changelog

本项目的所有重要变更都记录在此文件。

格式遵循 [Keep a Changelog](https://keepachangelog.com/zh-CN/1.1.0/)，版本号遵循 [Semantic Versioning](https://semver.org/lang/zh-CN/)。

## [Unreleased]

## [1.0.0] - 2026-12-23

### Added

- 单操作者**主席台**：发言名单、动议、点名、表决、起草五大面板，无需登录、无需按席位注册。
- 依据《议事规则（定稿）》一百五十条实现议事引擎：通过条件表、动议八级排序、法定人数 2/3、程序性/实质性表决、票仓与代管票、议案与修正案流程、内阁会议与决议、问题裁决与纪律留痕。
- 模联通用动议层：主持磋商、自由磋商、结束辩论、暂停会议、延会、分割表决、重新表决、介绍决议草案、议场秩序/特权/咨询/实质问题等。
- 会议文件机制：提交 → 核准 → 分发 → 归档，含配额与状态守卫。
- 政府（内阁）模式：议程、待议事项、决议起草与投票、大臣任免。
- 投影大屏（只读）、三套主题、侧栏折叠、快捷键与窄屏适配。
- 撤销（Ctrl+Z）、手动存档/读档、自动备份（最近 20 份）、时间轴与会期/回合推进。
- 零依赖 Node.js 本地服务器，JSON 文件持久化；`DATA_DIR` / `STATE_FILE` 可覆盖数据位置。
- 单文件离线版构建脚本 `tools/build-single.js`。
- 独立《议事规则》文本 `docs/议事规则.md`、使用手册 PDF/DOCX 与 `docs/manual.html`。
- 零依赖测试套件（`node:test`）、静态检查脚本与 GitHub Actions CI。

### Security

- 静态与 JSON 响应统一附带安全响应头（`X-Content-Type-Options`、`X-Frame-Options`、`Referrer-Policy`、`Content-Security-Policy`）。
- 请求体上限 4 MB、畸形 JSON 返回 400、路径穿越拦截。

### Documentation

- 重写 README：徽章、界面预览、安装/更新/卸载、兼容性、开发与测试、贡献指南、英文摘要。

[Unreleased]: https://github.com/Trajan-by/crisis-linked-committee-solution-1920/compare/v1.0.0...main
[1.0.0]: https://github.com/Trajan-by/crisis-linked-committee-solution-1920/releases/tag/v1.0.0
