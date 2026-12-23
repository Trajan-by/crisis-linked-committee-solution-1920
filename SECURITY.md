# 安全策略

## 支持的版本

| 版本 | 是否接收安全更新 |
| --- | --- |
| 1.x（当前） | ✅ |
| < 1.0 | ❌ |

## 报告漏洞

请**不要**通过公开 issue 报告安全问题。

请使用本仓库的 GitHub 私密漏洞报告功能：

1. 打开 <https://github.com/Trajan-by/crisis-linked-committee-solution-1920/security/advisories/new>
2. 或进入仓库 **Security** 标签页 → **Report a vulnerability**

请在报告中尽量包含：

- 受影响版本 / 提交号；
- 复现步骤与最小示例；
- 影响范围（例如：任意人可在局域网读取会议数据、路径穿越读取文件等）；
- 如有可能，附修复建议。

我们会尽快确认收到，并在修复后公开致谢（如你愿意）。

## 威胁模型与已知边界

- 本软件面向**单操作者 + 一块投影**的会议现场设计，没有账户体系与权限隔离；`data/state.json` 保存会议状态。
- 默认监听 `0.0.0.0` 以便同一 Wi-Fi 下投影/代表用手机查看只读投影页。如果你不希望被局域网访问，请用 `HOST=127.0.0.1 node server.js` 启动，或在防火墙中限制 8741 端口。
- 请勿把 `data/` 目录提交到公开仓库；其中可能包含参会人员名单。
- 静态资源与 API 都只在本机/局域网提供，不提供远程同步；请自行备份 `data/`。

## 已采取的措施

- 统一安全响应头（`X-Content-Type-Options: nosniff`、`X-Frame-Options: SAMEORIGIN`、`Referrer-Policy: no-referrer`、`Content-Security-Policy`）。
- 请求体上限 4 MB；畸形 JSON 返回 400；静态文件路径穿越拦截。
- 不使用第三方依赖，减少供应链面。
