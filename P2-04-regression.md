# P2-04 自动化回归与本机监控

## 如何验证

Windows x64，Node.js 22（建议 22.20 或更高补丁版本）、pnpm 10、Python 3.12、Chrome 稳定版。服务端安装时保留可选的内置 PostgreSQL。首次准备和回归命令如下；任一步非零即停止排查，不要把测试切换到实际站点。

```powershell
pnpm install --frozen-lockfile
npm ci --prefix server
python -m pip install playwright==1.64.1
pnpm build:verify
pnpm test:integration
```

- `test`：配置、公共接口超时/重试/缓存、前进后退与直达页面导航逻辑，无需启动站点。
- `test:build`：用构建结果校验 SEO、HTTP 状态和静态资源包。商业授权证据另用 `node scripts/check-release-assets.mjs --commercial` 检查，普通回归通过不等于可商用。
- `test:integration`：临时目录、回环端口、内置数据库与 Vite 预览。测试登录/退出、会话、项目增删改查、发布与草稿隔离、真实文件上传/去重、检索/过滤/分页、冲突与无权限。Chrome 覆盖页面/详情路由、接口和分包异常恢复、后台确认取消、隐私选项、390/1440 像素首页与减少动态效果。独立数据库验证备份恢复、统计去重及转化。
- 两端构建完成后，用 `node scripts/regression.cjs --api-only` 可仅复测临时站点的 API，包括未登录访问统计接口的 401 和登录后的 7 天报表。此模式不运行浏览器、故障注入、备份和独立统计数据库用例。
- 后端构建后，`node --test server/database.test.cjs` 验证连接池断线、回滚失败和提交结果不明时不会自动重放。Windows 下 `node scripts/regression.cjs --db-recovery` 只启停新建的临时 PostgreSQL，检查同一个 API 进程的健康状态从 200 变为 503 再回到 200，并确认提交前中断的事务未生效。连接异常只输出固定提示，每个池每分钟至多一次。若实际丢失的是提交响应，应先核对写入结果，不能假定一定回滚。
- 不要单独对日常开发实例运行 `server/verify.cjs`。测试主站随机选端口；备份与统计测试分别使用 57463、58337，请勿并发执行多份。故意移开临时上传目录时应得到 503，恢复后回到 200；故意破坏备份时预期出现校验失败 400。以断言与最终退出码为准。
- GitHub Actions 配置见 `.github/workflows/regression.yml`。推送、PR、手动触发均使用 Windows 执行上述步骤，不发布、不接入实际数据库。配置存在不表示远程 CI 已运行。

## 运行中检查

启动最新版 API 后，用与其相同的环境配置另开终端。本机默认开发配置；生产服务需先设置 `$env:YC_ENV='production'`，并确保同一份生产配置可用。

- `pnpm monitor` 单次探测，正常退出码 0，服务异常或响应无效为 1。
- `pnpm monitor:watch` 前台持续探测，每次完成后间隔 30 秒，Ctrl+C 退出。每次仅输出时间、HTTP 状态、数据库/上传目录可用性、耗时与总状态，无外部上报。
- `GET /api/health` 读取站点记录，同时检查数据库不在恢复或只读模式、当前角色可以更新站点表和插入媒体表；检查上传目录的访问权限、可用空间及文件系统提供的剩余 inode。不写入数据库或探测文件。正常返回 200；异常或超过 3 秒返回 503。探测程序直连本机 127.0.0.1 的 API 端口，4.5 秒超时，连接失败记为状态 0。先核对服务进程和端口，再检查数据库权限和上传路径容量。
- `YC_HEALTH_MIN_FREE_MIB` 是上传盘最低剩余空间，默认 512 MiB，允许 256 至 1048576 的整数，修改后需重启。低于阈值或容量查询失败时 `storage=false`，接口不公开容量和路径。阈值不是容量承诺，不能替代生产配额、备份磁盘和真实写入验收。后端构建后可运行 `node --test server/health.test.cjs`。
- 这不是公网连通性、证书、可用磁盘容量或实际上传成功的保证；没有自动重启、远程告警或后台常驻进程。
