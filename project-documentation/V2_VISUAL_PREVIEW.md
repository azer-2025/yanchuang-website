# V2 第一版视觉原型交付

## 本轮文件

调整：src/prototype/OceanHome.tsx、HomePage.tsx、Public.tsx、CaseBrowser.tsx、App.tsx。

新增：src/prototype/ProfessionalGuide.tsx、guideContent.ts、PrimaryLinks.tsx、guide-v2.css；public/media/guides/四张场景照片及SOURCES.md；本文档。dist通过Vite重新生成。

Admin.tsx、model.ts、business.css、projectShowcase.ts已有上一轮改动，本轮没有调整它们。没有修改依赖、锁文件、后台或独立guolei项目。

## 首页

六个板块按海洋、精选项目、专业专区、服务与保障、心里话、品牌介绍排列。保留home-intro、service-cases、directions、service-process、heartfelt、service-assurance、contact原有锚点；service-assurance成为合并服务区域内的子锚点。

精选项目继续读取已发布且推荐的数据，默认4项。卡片复用CaseCard；不再用学生情境故事作为首页项目表达。原StoryCard与故事数据保留。

服务内容、合作流程、修改跟进和保障合并。品牌介绍读取现有company数据；没有编造团队成员或业务业绩。

## 专业专区

原四个/directions路由不变，CasesPage分支改为ProfessionalGuide。/computer兼容路径也复用软件指南，/other仍为案例中心。旧DirectionPage源文件保留但不挂载。

每页4张方向卡；单卡展开、切换和再点收起。展开内容包括介绍、设计内容、技术、注意点。桌面两列、手机单列；减少动态效果时关闭过渡。

各页有1组专业结构图、3条注意事项和咨询CTA。专区内部不渲染项目案例和详情链接。内容为本地guideContent示例配置，不新增后台管理。

## 案例与导航

复用/cases和/cases/:id；案例内容继续使用现有summary、features、stack、blocks和媒体配置。详情新增技术组成和按原内容提取的设计说明/成果，明确标记演示。没有生成真实成果叙述。

主导航统一为首页、项目案例、专业专区、服务与保障、心里话、关于我们，咨询单独展示。首页关于我们与内页指向一致。

## 验证与限制

TypeScript、Vite构建及check-v02、check-home-v21、check-ocean-v1通过。npm未在当前执行环境PATH中，使用node直接调用本地tsc和vite，未安装依赖。

浏览器验证四专区的展开/互斥/收起，无项目详情链接；首页顺序和4张精选卡，服务跨页锚点；案例中心、编辑器和统计页可打开。390px宽检查首页、四专区、案例列表和详情无水平溢出。没有操作后台保存、删除或重置。

每个专业首版暂用一张本地场景照片，不同卡片使用不同取景；它们是示意而非真实成果，下一轮可替换为每个设计方向的专用图。详见public/media/guides/SOURCES.md。

微信二维码、演示案例、公司介绍与历程继续保持原型/待核实标识。媒体仍为本地临时预览机制，没有云存储。专业指南深度为首版示例，没有技术专题页。

## 启动

一般环境：npm run dev -- --host 127.0.0.1；构建npm run build。

当前环境可用：node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173。

访问http://localhost:5173/，后台http://localhost:5173/admin。
