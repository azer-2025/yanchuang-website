# 后台管理与待完善事项

日期2026-11-02。源码静态审查；各后台页面字段、操作、存储和状态详见PAGE_FUNCTION_DETAILS。8个菜单模块，10个后台页面状态；不是10套后端系统。

## 后台能力总表

|能力|位置/代码|结果与保存方式|
|---|---|---|
|认证|App.tsx|无登录/权限|
|概览|Admin.Dashboard|本地案例计数；非访问指标|
|案例增删改发布|Admin.CaseManager/Editor|localStorage可用，有删除确认，草稿不公开|
|封面/图片视频|Admin.MediaPicker|选文件预览，非上传；刷新丢文件内容|
|案例排序|未有操作UI|新案例前插，编辑不重排|
|模块排序|Editor.move|五类模块上下移并保存blocks|
|方向管理|BusinessZones.ZoneSettings|文案关键词顺序可存，不能新增方向或改visual/code|
|分类管理|Admin.Categories|增改/删除空分类可用|
|首页管理|Admin.ContentSettings(home)|部分字段保存后不影响当前首页|
|故事管理|caseStories/StoryCard|推荐和项目能改，独立叙事字段/visible/order无编辑UI|
|心里话|home设置→OurWords|单篇开场正文可改，无文章增删/列表/发布管理|
|公司管理|company设置|关于页四字段可改，不控制首页流程|
|微信管理|ContactSettings|文本持久，二维码图片仅会话|
|统计|Admin.Stats|硬编码演示，无采集|
|恢复演示|DemoReset|确认后seed覆盖全本地数据，无备份或撤销|

## 数据与操作限制

App.update先localStorage.setItem成功再setDb，失败提示。key：yanchuang-prototype-v01。无数据库、云端API、跨设备同步、账号和版本恢复。未见storage事件跨标签同步。读取只做基础结构验证；normalizeBusiness兼容旧分类并补默认示例，不是服务器迁移。

Media元数据持久；URL.createObjectURL放mediaUrls Map，仅当前会话；内置public src可刷新复用。未见替换/删除时revokeObjectURL，长会话内存影响待核实。Editor有名称和分类校验，没有完整业务/文件大小约束。离开保护未覆盖浏览器popstate。

## A. 有入口但尚不完整

1. /admin/home的标题、副标题、服务、历史优势可保存但OceanScene/HomePage不读取，不能据“保存成功”认定首页改变。
2. 所有咨询按钮可定位#contact，但默认微信为空、二维码占位，真实沟通未闭环。
3. 本地图片视频及二维码可预览，不是正式文件上传，刷新失效。
4. 案例故事卡仍可能用按id固定故事标题，编辑项目名称未必改变故事叙事；story编辑UI缺失。
5. Categories说明仍写分区筛选，而方向页已取消筛选，全站列表仍保留。

## B. 演示与占位

初始10例：嵌入式2、软件4、机械1、经管艺术体育3，非客户成果。ProjectArt概念窗口/图表/模型不是可操作系统；图中数字非公司业绩。public/demo SVG/webm为示例。caseStories四故事为虚构经历。公司介绍/发展历程及联系方式待核实，页脚备案待补充；OurWords初稿；Stats全为固定演示数据。海洋WebGL确实实现，film=null，未启用预留视频源。

## C. 后台不能管理、需要改代码

- OceanScene/oceanMedia/oceanShader：海洋文字、CTA、素材、动画参数。
- HomePage/homeV2Content：当前首页四服务/五流程/保障/心里话摘要。
- homeV2Content/business/DirectionAssembly：默认首页分区文案适配、英文code/visual、插画。
- caseStories：故事标题/问题/支持/成果/顺序/可见性无专门后台UI。
- OurWords：固定标题摘要签名；多文章系统不存在。
- Public/OceanHome/CaseBrowser：导航页脚品牌备案、CTA、方向底部文案。
- CaseDetail的presentation支持引文/成果/分隔线/说明，但Editor没有对应样式选择器。

## D. 建议（不是现有功能）

可考虑对齐后台字段与实际前台消费；正式内容审核和持久媒体；需要时再加入案例排序、故事编辑、多文章和备份导出。正式系统另需数据服务及认证。严格路由匹配、初始hash/历史滚动恢复、SPA部署fallback值得专项检查；移动兼容、GPU性能、无障碍与素材授权待验收。

## 跳转问题与重复入口

首页顶栏“关于我们”去#heartfelt，页脚同名去/about，语义不一致。详情返回/cases不保留来源方向。/computer是软件兼容页，/other是全部案例而非新分区。方向Hero和底部重复咨询、首页和页脚重复导航属于可用复用。没有发现常规路由链中明确指向不存在业务页的链接，真实咨询的断点来自占位配置。

App按startsWith/split匹配较宽松；跨页hash仅一次RAF，初始深链/前进后退定位未专门保障，待实测。CaseLibrary保留旧zone分支，但实际调用不传zone，其中“继续看案例”不是当前DirectionPage的可见入口。

## 本轮范围

只读检查入口、路由、前后台组件、数据、动画与样式；仅生成四份文档。未执行构建（避免改dist）、未操作保存删除、未读取当前浏览器localStorage，不声称本轮全部UI操作/生产部署已测试。独立guolei项目、依赖内部及工具目录不计官网业务页面；其服务另待核实。公司真实性、素材授权、实际客服联系方式不能从代码确认。
