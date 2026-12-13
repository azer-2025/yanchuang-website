# P1-10 本机健康探测与告警接入

**当前仅输出本地 JSON 行，不会发出邮件、消息或 Webhook，也未启动生产守护进程。**

## 运行与验证

- Node.js 22，在项目根目录执行 `node --test scripts/monitor.test.cjs`。测试使用临时回环 HTTP 服务，不需要真实数据库。
- `pnpm monitor` 只检查一次，健康退出 0，异常退出 1。配置或运行错误在 stderr 输出 `monitor_error`。
- `pnpm monitor:watch` 在前台持续运行，每次结束后等待 30 秒，不并发；Ctrl+C 退出。不要用反复启动单次探测替代持续模式，进程重启后连续计数与事件状态会清零。
- 只访问本机 127.0.0.1 的 API 端口 /api/health，不跟随重定向，不检测公网域名、证书、页面或反向代理。总超时 4.5 秒，响应头上限 8 KiB，正文上限 2 KiB。仅 HTTP 200 且 ok/database/storage 均为 true 判健康。
- 每行记录 UTC 时间、状态码（未收到响应为 0）、耗时 ms、ok 和 reason。dependency 时查看 database、storage；service_timeout 是服务自报超时，timeout 是探针超时；connection 表示连接异常；invalid_response、oversized、service 分别表示格式、大小、服务状态异常。未返回有效检查项时不猜测依赖状态。不记录原始响应、请求头或异常详情。

## 上线前清单

1. 由运维在与 API 同一网络命名空间配置 Node 22、YC_ENV=production 和现有服务所需的生产配置（共用 server/config.cjs，含 YC_API_PORT、YC_ORIGIN、数据目录与外部数据库参数）。用受控环境注入，不把凭据写入仓库或日志。先单次探测。
2. 用进程管理器托管单个持续实例，收集 stdout/stderr，限制日志访问并配置轮转；监控进程退出及超过 120 秒没有采样需单独报警，以免主机故障时静默。
3. 持续模式每次输出一行。按 event 路由：sample 只入日志；连续 3 次失败输出一次 alert，open=true；持续失败不重发；连续 2 次成功输出一次 recovery，open=false。failures 与 successes 是当前连续计数。以环境和实例作为事件去重键。
4. **待配置和验收**：确认接收人、通知渠道、脱敏范围与日志保留策略，在日志平台配置事件规则。先在隔离环境模拟故障、短暂恢复、持续恢复与采样中断，核对收件和去重后再上线。不要为演练停用生产依赖。

## P1-16 Production supervisor example

- `deploy-examples/yc-health-monitor.service` is a sample only. Confirm the Node 22 path, release directory and a dedicated unprivileged `yc-monitor` account with read/execute access. Do not give the monitor access to the site's data or credential files.
- Standalone mode reads only `YC_MONITOR_ORIGIN` (the site's HTTPS origin, used solely as the Host header) and `YC_MONITOR_API_PORT` (local API port, defaults to 3519). Configure these in `/etc/yanchuang/monitor.env`; do not copy the site's runtime environment file. Test with `node scripts/monitor.cjs --standalone` before enabling watch mode.
- Feed journal entries to the approved notification channel. Alert on `alert` and `monitor_error`, recover on `recovery`, and alert independently if there is no sample for 120 seconds. Deduplicate by service and instance. Add a separate outside HTTPS uptime check for DNS, TLS and reverse-proxy failures; this localhost probe cannot see those failures.
- Production acceptance still requires a real destination and a verified alert plus recovery delivery using an isolated service. Do not induce faults on the production site.
