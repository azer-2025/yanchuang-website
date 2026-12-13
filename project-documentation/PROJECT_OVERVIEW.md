# 研创亦行官网代码盘点

> P2-05（2026-12-13）：以下为 11 月历史快照，旧首页、ComputerZone、ImmersiveHome、RealtimeOcean、StoryCard、OurWords 等未挂载源码已移除，可从 Git 基线 59ddbed 查阅。现行路由见 src/publicHead.ts 与 src/prototype/App.tsx；/computer 对应软件方向，/about/our-words 归一至首页。保留脚本使用的 caseStories、Tailwind 扫描的 SeaFooter 和第三方许可。

盘点日期：2026-11-02。依据当前源码静态分析，不依据历史 README 推定功能。不执行保存、删除、重置、构建或数据迁移。本文“已完成”仅指本地前端逻辑已实现，不代表生产服务。浏览器现有 localStorage 的自定义数据未读取，数量以初始数据为准。

## 技术与实际运行入口

React 19 + TypeScript/TSX + Vite 6；ReactDOM createRoot，StrictMode。无路由库、UI 框架或大型动画依赖。package.json 声明版本范围而非精确安装版本。

实际链路：index.html → src/main.tsx → src/prototype/App.tsx 的 PrototypeApp。首页为 OceanHome，旧 Home/ComputerZone 文件不是当前入口。运行命令 npm run dev；构建 npm run build（tsc -b && vite build）；预览 npm run preview。本次未运行构建，避免写入 dist 和 tsbuildinfo。

## 目录及用途

|目录/文件|用途与是否参与主站|
|---|---|
|src/prototype/|当前官网、后台、数据模型、页面和叠加样式的主要实现|
|src/ProjectArt.tsx、ProjectVisualExtras.tsx|主站复用的项目示意图，不是真实项目界面|
|src/Home.tsx、ComputerZone.tsx、旧数据及 CSS|历史实现；当前主入口没有挂载，不计作现有页面|
|public/demo/|内置 SVG 图片与 webm 演示视频|
|public/media/ocean/|当前海洋表面、水下纹理/回退图|
|public/ocean/|其他海洋素材留存；目录存在不等于当前在播放其中视频|
|scripts/|三个原型检查脚本及演示视频生成脚本|
|review/|截图、评审材料，不是路由目录|
|dist/|生产构建产物；不是内容编辑源|
|.signal-cleanup-build-check/|独立构建验证产物，不是运行入口|
|node_modules、.pnpm-store|依赖与包管理文件|
|.prototype-tools/|本地工具；不属于当前主站运行时依赖，不能据此认定可删除|
|guolei-os、guolei-twin|具有各自 package.json/src/dist 的独立子项目；根入口无引用，不计入官网页面。其后端/第三方能力未审计|
|brand-avatar-output/|品牌输出素材目录；未确认正式使用关系|
|project-documentation/|本轮新建说明文档|

## 核心模块

- App.tsx：自制路由、全站 db 状态、本地保存、提示、前后台壳。
- Public.tsx：公共导航/页脚、案例卡片与详情、媒体、咨询、关于页。
- CaseBrowser.tsx：方向页 DirectionPage 与全站 CaseLibrary 两条展示链。
- business.ts/BusinessZones.tsx：四方向定义、Hero、后台分区编辑。
- model.ts：数据库形状、默认案例、分类、localStorage 读取及旧分区归一化。
- Admin.tsx：管理路由、编辑器、内容设置、模拟统计。
- OceanHome/OceanScene/RealtimeOcean/oceanShader：首页结构、滚动状态、WebGL 渲染。
- HomePage/homeV2Content/caseStories/StoryCard/OurWords：首页内容、叙事卡片、单篇阅读页。

## 路由与数据

App 读取 location.pathname，拦截同源普通链接，history.pushState 更新 React 状态；popstate 处理前进后退。跨页锚点通过 requestAnimationFrame + scrollIntoView，当前页锚点交浏览器。不是 React Router，没有集中严格路由表。

默认数据来自 model.seed()，分区来自 business.ts；优先读取 localStorage['yanchuang-prototype-v01']。update 先 JSON 序列化保存，成功后更新界面；失败显示存储错误。只保存在同源同浏览器，不跨设备，没有 API/数据库/账户同步。读取结构损坏时回退默认值，缺少完整字段校验。

图片/视频：Media 元数据可以保存；本地 File 生成 objectURL 放在内存 Map。刷新后临时 URL 丢失，仅文件名残留。内置 public 资源 src 能跨刷新使用。没有文件服务或云存储。

后台与前台共享同一 db 与 update，没有权限隔离、登录或服务器。当前主站 src 未发现 fetch 接口调用或第三方业务服务 SDK；微信仅展示联系方式，没有微信 API、在线会话或统计采集。浏览器 WebGL/History/Storage/File API 不属于第三方服务。

## 视觉与交互规范

基础 prototype.css：微软雅黑、苹方、system-ui；正文 #25374b，深蓝 --ink #203c5f、--blue #214c7e，辅助 #7c8da1、边框 #e1e8f0、浅底 #f4f7fb。p-wrap 宽 min(1180px,100%-64px)，常规 section 上下70px，按钮约46px高、4px圆角，标题/正文层级由页面覆盖。手机断点主要760px，间距和文字缩小、卡片单列、后台表格横向容器与菜单折叠。

首页另有 home-v2/home-v21/home-surfaces/dive 等覆盖：暖白 #eeece5、低饱和青灰、深青咨询区域。首页导航海面/陆地切换，内页 p-nav 为82px sticky 导航。整体品牌相关，但首页与内页不是完全相同的一套字体尺寸、色值或卡片体系。

分区内页案例桌面双列；底部引导双列 flex 卡片，按钮底部对齐。公共 CaseCard 整卡链接、技术标签 span；全站列表筛选标签是 button，两者不同。

首页专业 SVG：DirectionAssembly 独立元素位移/旋转，hover/focus-within 300ms 归位，连接线120ms显现；761px以上显示；减少动态模式关闭过渡。不是两张图片切换。

海洋：film=null，当前是原生 WebGL shader + 两张纹理，不是参考视频自动播放。滚动进度驱动镜头/下潜/退出渐变；RAF 更新波浪时间，暂停不阻止滚动镜头。屏幕外或标签页隐藏停止绘制；低帧率降低分辨率，WebGL失败回退图片；prefers-reduced-motion 降级。没有引入 Three.js。视频播放分支已写但未配置片源。

手机已有 CSS 响应式与菜单、海洋降级，不等于已完成全面移动设备验收。本轮仅代码检查，真实性能、不同 GPU/浏览器兼容性待核实。
