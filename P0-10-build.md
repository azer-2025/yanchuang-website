# P0-10 · 官网统一发布构建

从仓库根目录使用 **Node 22.20+（22.x）**、pnpm 10.12.4，依赖按两个锁文件安装：`pnpm install --frozen-lockfile`、`npm ci --prefix server`。使用干净工作区，不要在服务正在使用的部署目录上编译。

- 开发与 CI：`pnpm build:verify`。依次跑基础测试、打包边界测试、服务端 TypeScript、前端类型检查与 Vite 构建、生产路由和静态资源校验，然后比对服务端本次编译输出清单。生成 **dist + server/dist**，不是可发布包。单项 `pnpm build` 仍只构建前端，`pnpm build:server` 只构建后端。CI 随后还跑独立的 Windows 集成测试，不发布。
- 正式打包：`pnpm build:release`。重新执行同一构建，再查 [素材商业授权](P2-03-release-assets.md) 与 [正式内容和容灾证据](P0-12-14-readiness.md)。用 `YC_LAUNCH_EVIDENCE` 指定仓库外的私有证据文件。任何一步未通过都以非零状态退出，不生成新的正式目录；不要绕过门禁直接部署 dist，也不要拿旧包代替本次结果。
- 仅在终端显示 **Release directory** 后，取该路径的完整目录 `release/<清单 SHA-256>/`。其中 `sha256.json` 按相对路径排序，无构建时间和机器路径，记录各文件的 SHA-256；相同内容复用已核验的同名目录，不覆盖。请先校验再装依赖，目录摘要不是签名。中断留下的 `.building-*` 是未完成临时目录，不可发布。发现旧的输出、链接、额外文件时，应使用全新工作区重建，不要删除业务数据。
- 包内仅含前端资源白名单、当次服务端编译文件、服务端依赖清单与锁文件、生产/备份/监控入口及加载配置的代码。**不包含**源码目录、原始素材目录、依赖、测试、实际配置与凭据、上传、数据库、备份和证据。构建不读取 Vite 的 .env 文件，也不向构建脚本传递 VITE_* 或 YC_* 配置；上线证据路径只交给证据校验脚本。
- 该步骤不启动服务、不部署、不上传。获批部署时才在包目录 `npm ci --prefix server --omit=optional`，按[生产说明](本地管理说明.md)在仓库外注入生产配置并执行 `node server/production.cjs`。备份、监控入口分别为 `node server/backup.cjs` 与 `node scripts/monitor.cjs --watch`，另设 `YC_ENV=production`；公开目录只允许由生产服务按规则提供，禁止将发布包根目录映射为静态目录。
