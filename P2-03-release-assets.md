# P2-03 发布资源与授权记录

**仅完成本地打包清理，不代表可商业发布。** 原始素材与历史记录仍在库内。只发布全新构建的 dist，不要把 public、仓库根目录、历史 dist、Vite 开发服务暴露到公网。替换旧部署时须核查旧静态目录和 CDN 缓存，不能只增量覆盖。

## 复查（仓库根目录，Node 22）

~~~sh
pnpm build
node scripts/check-ocean-v1.mjs
node scripts/check-release-assets.mjs
node scripts/check-release-assets.mjs --inventory
node scripts/check-release-assets.mjs --commercial
~~~

普通检查仅验包装：逐文件校验 public 与 dist 的哈希、代码许可、静态引用、非预期文件；自定义构建目录可作为位置参数传入。动态路径修改后还需跑首页和案例页浏览器回归。商业发布前必须单独执行最后一条，失败则停止发布；本地开发构建不依赖签核。

- Vite 禁止整目录复制，改用 [精确清单](scripts/release-assets.mjs)。新增 public 文件默认不公开；明确用途并核查授权、许可声明后才加入。Vite 通过源码导入的文件另走 assets/，不要把历史媒体改成源码直引。
- 不发布 media/ocean/ 下的 douyin-ocean-plate.mp4、douyin-ocean-plate-clarity.mp4、douyin-reference.mp4、reference-surface-clarity.mp4、reference-underwater-clarity.mp4、wave-dive.mp4，及 ocean/surface-dive-v06.mp4。它们是不同版本，并非逐字节相同。排除 shipcraft-footer.html、全部 Markdown（含素材说明、参考视频接入记录）和未用旧图。src/prototype/assets/courses/ 下四套旧循环视频及海报也不在当前构建中。未删除源文件。
- 仍须保留 demo/project-demo.webm 与 demo/project-screen.svg（内容模型允许引用）、案例库 ocean/coast-v05.webp、media/ocean/wave-{surface,underwater}.webp、阶段/机械/首页的动态拼接素材。保留演示播放按钮所需的影片不等于已取得使用权。

## 待核验清单（路径相对 dist）

| 素材 | 已知线索与处理 |
| --- | --- |
| media/ocean/douyin-reference-clarity.mp4 及 douyin-reference-surface-clarity.webp | OceanScene 对话框仍使用。根据 [原始记录](public/media/ocean/ASSETS.md)，保留录屏界面与原音轨。需核对画面、界面、录音和音乐的商业网络传播、剪辑许可；无法提供时替换为自制影片和封面或另行下线播放入口。 |
| media/ocean/web/{portrait,wide}-{surface,dive,underwater}.mp4、media/ocean/douyin-ocean-plate-{surface,underwater}-clarity.webp | 参考片修复、裁切衍生物，静音不等于已获画面许可。需原片授权链，或用自摄母版按相同时间轴重新转码并重做静态图、分享图，再验滚动、首屏与减少动态效果。其他海面/水下旧图需独立核源。 |
| media/footer/signal-scene.mp4、media/about/glass-orb.webm 与 glass-orb.webp | [页脚记录](public/media/footer/README.md) 仅注明 CDN 来源；玻璃球未见独立商用凭证。向创作者核实或改为自有渲染。 |
| media/guides/{embedded,software,mechanical,management}.jpg、media/obol/ 下清单内插画 | [指南](public/media/guides/SOURCES.md)、[画作](public/media/obol/PAINTINGS.md) 记载了 Unsplash、Wikimedia Commons、渲染及合成来源。逐张核实原图版本、署名、商用和改编范围、肖像等；不能将素材网站、画作年代或风格转换当作整张合成图的授权。可换自制示意图。 |
| 其余图片与演示媒体，含图标、演示界面、插图、assets/ 中构建导出的 SVG/WebP | 以 --inventory 的逐文件路径及 SHA-256 为准。补齐制作归属、委托协议或素材许可记录；缺失时换自有作品。代码内联图、后台上传和外部链接不在文件校验范围，须另查。 |

[scripts/commercial-rights.json](scripts/commercial-rights.json) 初始为空。经授权审核人核实后，以每个文件路径为键，值包含 sha256（取自 --inventory）、holder（权利人）、evidence（内部凭证编号）、reviewer（复核人）、scope（范围、期限、渠道和署名条件等）以及明确的 commercialWeb 布尔值 true。不要提交合同原文、个人信息或密钥。缺记录、文件变更或未确认都会返回非零；程序不能鉴定凭证真伪或有效期，发布负责人还需核验证据。

## 保留的声明

- Inter、Nunito、DM Sans：三份 SIL OFL 1.1 声明与字体一起保留在 fonts/{Inter,Nunito}-OFL.txt 和 media/ocean/dm-sans-OFL.txt。
- ASCII Sharks：licenses/ascii-sharks.txt 与 src/vendor/ascii-sharks/LICENSE 逐字节一致，来源版本见其 README。ASCII Folder：media/ascii-folder/LICENSE.txt。两者均有 MIT 声明，不能据此推断无关第三方素材权利。
- licenses/third-party.txt 由安装包生成：React、React DOM、Scheduler、Three.js、qrcode-generator（MIT，保留源头版权及商标说明）、lucide-react（ISC 和部分图标 MIT）。当前未发现 glisse 运行时引用。更换依赖时须重新检查实际打包模块及 NOTICE，以上不是后端或开发工具的完整依赖审计。
