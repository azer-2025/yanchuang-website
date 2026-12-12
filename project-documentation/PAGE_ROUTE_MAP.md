# 研创亦行官网代码盘点

盘点日期：2026-11-02。依据当前源码静态分析，不依据历史 README 推定功能。不执行保存、删除、重置、构建或数据迁移。本文“已完成”仅指本地前端逻辑已实现，不代表生产服务。浏览器现有 localStorage 的自定义数据未读取，数量以初始数据为准。

## 计数口径

21项有效路径规则：前台9项（四方向分别计，案例详情动态模板计1）、兼容路径2项、后台10项。去除两个兼容路径为19个页面状态；并不代表21套独立组件。后台8个菜单模块，其中案例管理另有新增/编辑两个状态。另有公共未找到、后台未知页、编辑不存在三个错误展示状态，不计正常页面。动态案例实例数量随本地数据变化，不纳入模板计数。

## 页面树

```text
官网 /
├─ 首页锚点 home-intro / directions / service-cases / service-process / heartfelt / service-assurance / contact
├─ 专业方向（概念分组；/directions 本身没有页面）
│  ├─ /directions/embedded
│  ├─ /directions/software
│  ├─ /directions/mechanical
│  └─ /directions/management
├─ /cases → /cases/:id
├─ /about
│  └─ /about/our-words（入口在首页，不在关于页正文）
├─ /computer、/other（兼容映射，不重定向地址）
└─ /admin
   ├─ cases → cases/new、cases/:id
   ├─ zones
   ├─ categories
   ├─ home
   ├─ company
   ├─ contact
   └─ stats
```

## 路由清单

|路径|组件|入口|
|---|---|---|
|`/`|OceanHome|首页直接|
|`/directions/embedded`|DirectionPage + ZoneHero|首页卡片/菜单/页脚|
|`/directions/software`|DirectionPage + ZoneHero|首页卡片/菜单/页脚|
|`/directions/mechanical`|DirectionPage + ZoneHero|首页卡片/菜单/页脚|
|`/directions/management`|DirectionPage + ZoneHero|首页卡片/菜单/页脚|
|`/cases`|CaseLibrary|首页浏览全部/页脚|
|`/cases/:id`|CaseDetail|首页故事卡或列表卡片|
|`/about`|AboutPage|首页页脚；内页导航|
|`/about/our-words`|OurWords|首页心里话阅读全文|
|`/computer`|DirectionPage（软件）|兼容入口，无主要导航|
|`/other`|CaseLibrary（全部）|兼容入口，无主要导航|
|`/admin`|Dashboard|首页菜单/页脚|
|`/admin/cases`|CaseManager|后台菜单|
|`/admin/cases/new`|Editor（新增）|概览/案例管理|
|`/admin/cases/:id`|Editor（编辑）|概览/案例表/分区关联|
|`/admin/zones`|ZoneSettings|后台菜单|
|`/admin/categories`|Categories|后台菜单|
|`/admin/home`|ContentSettings(home)|后台菜单|
|`/admin/company`|ContentSettings(company)|后台菜单|
|`/admin/contact`|ContactSettings|后台菜单|
|`/admin/stats`|Stats|后台菜单|

源码：src/prototype/App.tsx 负责前台分派，Admin.tsx 负责后台；方向页在 CaseBrowser.tsx，其他公共页面在 Public.tsx，ZoneSettings 在 BusinessZones.tsx。

参数：方向只允许 embedded/software/mechanical/management；案例 id 来自 db.cases，前台必须 published。后台 new 是保留新增标识，其他 id 必须存在。初始详情：campus、jobs、image、mini、machine、finance、demo-stm32、demo-matlab、demo-design、demo-sports，共10个，均为演示。

当前解析按 startsWith 和 split，未严格匹配完整路径，部分额外尾段仍会落入已有页面；/admin 前缀也较宽。未知前台地址显示未找到并返回 /cases；未知后台 section 返回概览；不存在编辑 id 返回案例管理。没有真正 HTTP 404 处理。

## 实际访问路径与断点

|路径|实际结果|
|---|---|
|首页→方向→案例→详情→#contact|浏览链完整；默认二维码占位，真实微信沟通未闭环|
|首页→方向→咨询当前项目|跳到当前页咨询，不提交表单，不传方向上下文|
|方向→了解服务内容|/#service-process；服务说明→#contact|
|首页服务案例→详情|故事标题与详情项目名可能不同，但同一 id|
|首页→全部案例→搜索/方向/分类/技术筛选→详情|前端筛选可用；刷新丢失筛选状态，无 URL 查询参数|
|首页心里话→单篇→咨询|单篇阅读完整，无文章列表或分页|
|首页页脚→关于我们→咨询|公司介绍与联系方式展示，无预约提交|
|后台新增→保存草稿→编辑→发布→前台详情|本地状态链成立；本轮未实际保存数据|

重复入口：首页/页脚/方向菜单都可到分区；Hero 与底部都可到咨询，属于导航复用。首页顶部“关于我们”实际到 #heartfelt，而页脚同名入口到 /about，存在名称语义不一致。案例详情统一返回 /cases，不返回来源方向；这是上下文丢失而非坏链接。

没有文章列表入口、没有独立 /services 页面；不应视为遗漏的已实现路由。旧 Home、ComputerZone、ImmersiveHome、Sculpture 等文件没有当前路由入口。CaseLibrary 中保留 zone 条件旧分支，但当前调用未传 zone，旧“继续看案例”不在正常方向页面显示。

跨页锚点有代码实现；初始直接带 hash 的浏览器定位和前进后退滚动恢复未专门处理，刷新/异步渲染场景待浏览器核实。生产服务器是否配置 SPA fallback 未检查。没有发现当前正常路由表指向不存在业务页的明确链接，但真实咨询受占位内容限制。
