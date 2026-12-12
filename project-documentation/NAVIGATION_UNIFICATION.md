# 全站导航统一整改报告

## 实际页面与层级

官网没有路由库；入口为src/main.tsx → src/prototype/App.tsx，后台子路由由Admin.tsx分派。21项有效路由规则，按默认10个项目展开后检查了30个页面实例。

|层级|路径|页面|统一返回父级|
|---|---|---|---|
|首页|/|OceanHome|不显示返回|
|一级|/cases|项目案例中心|不显示返回|
|一级|/about|关于我们|不显示返回|
|一级兼容|/other|案例中心别名|不显示返回|
|二级兼容|/computer|软件专业指南|/#directions|
|二级|/directions/embedded|嵌入式专业指南|/#directions|
|二级|/directions/software|软件专业指南|/#directions|
|二级|/directions/mechanical|机械机电专业指南|/#directions|
|二级|/directions/management|经管艺术体育专业指南|/#directions|
|二级|/cases/:id|项目详情|/cases|
|二级|/about/our-words|心里话单篇页|/about|
|后台根|/admin|仪表盘|不显示返回|
|后台二级|/admin/cases|案例管理|/admin|
|后台三级|/admin/cases/new|新增案例|/admin/cases|
|后台三级|/admin/cases/:id|编辑案例|/admin/cases|
|后台二级|/admin/zones|业务分区管理|/admin|
|后台二级|/admin/categories|分类管理|/admin|
|后台二级|/admin/home|首页内容|/admin|
|后台二级|/admin/company|公司介绍|/admin|
|后台二级|/admin/contact|微信设置|/admin|
|后台二级|/admin/stats|演示统计|/admin|

项目详情逐一访问的id：campus、jobs、image、mini、machine、finance、demo-stm32、demo-matlab、demo-design、demo-sports。

心里话虽然出现在一级导航菜单中，实际是/about下的二级路由，本轮统一补顶部返回。

专业指南卡片是页内展开，没有独立设计方向详情或更深层页面。项目详情没有独立图片、视频子页；预览为后台弹窗，不是新路由。服务与保障为首页锚点，未开发独立服务二级页面。不能将这些尚不存在的页面列为已验收页面。

## 发现的问题与清理

- 顶部返回的旧显示条件只覆盖专业、项目及computer，遗漏心里话和后台子页。
- 项目详情有顶部返回及正文返回；心里话只有正文返回。正文通用返回已移除。
- 旧ZoneHero返回入口在历史组件中残留，已清理；当前专业指南保留明确的“探索其他专业”业务入口，用右箭头区分通用返回。
- 未在当前主站找到左下角悬浮返回组件，未虚构已删除的组件。未修改独立guolei子项目。
- 原返回依据单个previous URL和history.length，未验证历史链，锚点与刷新场景缺少完整管理。
- 后台侧栏+顶栏为独立布局：复用同一NavigationBack，放在原顶栏公司标识左侧；侧栏Logo与菜单保留。顶栏滚动固定；手机按侧栏实际高度计算偏移，避免遮挡。
- 保留浏览项目、咨询、探索其他专业、后台查看网站、弹窗关闭等用途独立的导航；错误状态恢复入口改为“打开案例管理”等明确文案。

## 统一机制

NavigationBack.tsx负责一个返回控件，普通内页由SiteNav挂载。AdminNavigation.tsx为后台原顶栏的最小适配。首页OceanNav及一级页面不出现通用返回。

navigation.ts集中维护页面层级、父级和站内历史。会话记录保存在sessionStorage['yanchuang-navigation-v2']，每条浏览器历史带会话标识、索引和条目id。点击返回前校验当前URL、标识与记录是否一致，且前一条记录必须同源；只对已验证历史执行history.go(-1)。没有可信历史时使用站内父级。

直接访问不采信history.length或外部referrer，旧版本记录也不会冒充有效历史。刷新保留可信记录，浏览器前进/后退同步游标；新增访问截断旧前进分支。同页锚点替换当前记录，不形成虚假上一页。父级回退替换当前条目，避免父子来回循环。存储不可用时用内存记录，刷新后安全回退父级。

未知新路由默认按路径层级推导父级，可自动显示返回。将来需要特殊层级时在pageNavigation集中配置；本轮未新建不存在的业务页面。保留现有prototype-navigate离开确认机制，返回按钮也会经过确认。

## 本轮文件

- 新增：src/prototype/navigation.ts、AdminNavigation.tsx、scripts/check-navigation.mjs、本文档。
- 调整：src/prototype/NavigationBack.tsx、navigation-back.css、App.tsx、Public.tsx、OurWords.tsx、ProfessionalGuide.tsx、BusinessZones.tsx、Admin.tsx。
- dist由生产构建更新。业务文案、数据、媒体、服务板块、四专区正文和首页布局未调整；本轮仅变更导航及重复导航入口。

## 验收

桌面及390px移动端逐一检查30个页面实例：5个首页/一级/兼容根页面返回数量为0，其余25个实例返回数量为1，无重复正文返回，无页面横向溢出。所有深层实例桌面顶部、中部、底部，以及移动端顶部、底部检查均可见。手机箭头保持可点击，桌面显示“← 返回”。

实际点击：首页→专区→返回首页；列表→项目→咨询锚点→返回列表；后台案例管理→新增→返回管理；直接打开新增→父级管理→概览；首页→心里话→返回首页；关于→软件专区→刷新→返回关于；浏览器前进后再次返回正确。未保存或删除任何案例。

check-navigation.mjs验证站内真实来源、直接/外部进入安全、锚点、刷新、前进后退、父级循环及未来深层配置；TypeScript与生产构建通过。现有三个检查脚本通过。

## 预览

启动：node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 5173

首页：http://localhost:5173/
心里话：http://localhost:5173/about/our-words
项目详情：http://localhost:5173/cases/campus
后台三级：http://localhost:5173/admin/cases/new
