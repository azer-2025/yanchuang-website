# 海洋预览

- 海面、穿浪和水下均取自用户确认过的[参考影片](https://violetta.pro/legacy-ocean/media/reference.mp4)。`douyin-ocean-plate.mp4` 是 2560 × 1440、30 fps 的修复底片，局部补齐原录屏中标题和控件遮住的位置。
- 网页视频的母版为 `douyin-ocean-plate-clarity.mp4`。清晰版在亮度通道增强已有的浪纹和反光细节，按局部明暗约束增强量，保留 BT.709 色彩参数及原片分辨率、帧率和顺序。
- 旧海面、水下剪辑 `reference-surface-clarity.mp4` 和 `reference-underwater-clarity.mp4` 留在本地存档，网页使用下方的分段版本。
- “Watch the film” 使用同期制作的 `douyin-reference-clarity.mp4`，保留录屏中的界面并直接复制原音轨。减少动态效果时显示从清晰版导出的 WebP 封面。
- 首屏的 [DM Sans](https://github.com/google/fonts/tree/main/ofl/dmsans) 使用本地 Latin 字体文件，许可见 `dm-sans-OFL.txt`。

## 首页加载策略

- 横屏使用 `web/wide-*.mp4`（1920 × 1080），竖屏使用 `web/portrait-*.mp4`（960 × 960，按原 CSS 的横向 72% 位置裁切）。均为 H.264、30 fps，无声，索引前置。
- 海面循环从原片第 0 帧开始，共 123 帧。滚动穿浪从第 123 帧开始，共 202 帧，每 6 帧一个关键帧，首尾对应原片 4.10 和 10.80 秒。水下循环从第 324 帧开始，共 128 帧，与穿浪结尾共享一帧。帧编号从 0 起算。
- 首页静止时只请求海面视频，滚动时再准备相邻片段。离开可视区域后暂停。开启减少动态效果时使用静态图。关于我们区域的玻璃球使用同样的动静切换方式。
- 修改母版后，可在项目根目录执行 `node scripts/encode-ocean.cjs` 重新生成六段视频和玻璃球封面。需要 FFmpeg，启用 libx264、libvpx 和 libwebp。日常构建使用仓库内的成品，无需转码。
- 执行 `node scripts/check-ocean-v1.mjs` 验证时间映射、视频索引和文件大小。执行 `pnpm build` 生成发布目录。生产构建不复制 `vite.config.ts` 中列出的六个历史视频和母版，参考影片及在用资源保留。

### 可选的浏览器回归检查

安装有 Python Playwright 和 Chrome 的电脑可在站点启动后运行 `python scripts/check-home-loading.py http://127.0.0.1:5173`，也可传入生产构建的本地预览地址。检查使用全新浏览器上下文，等待首页出现后停留五秒，统计 Chrome 返回的解码后响应体字节数。此值不等同于压缩后的网络流量。脚本还会滚动首页，检查穿浪、返回、玻璃球和减少动态效果。

# 重绘底图存档

`sunset-surface.webp` 和 `sunset-underwater.webp` 由内置 ImageGen 生成，保留作之前的设计版本。

## 海面提示词

Create ONE new original photorealistic cinematic still, a landscape widescreen 16:9 background plate for an ocean website. Its upper two thirds are a clear atmospheric blue sky, quiet desaturated cornflower blue in the upper left (negative space for separately rendered dark navy text), nuanced warm cream and apricot clouds and small late-afternoon sun near x=77% and y=62%, with a short soft natural solar glow. The sea horizon is flat at exactly 67% down the image, uninterrupted across the width, no shore and no islands. Camera is floating centimeters over an open sea at sunset, close enough to feel immersed. Foreground bottom third is dark marine blue and slate cyan with nuanced natural swell, small irregular wind waves, crossing fine capillary ripples and wet highlights. Warm reflection only in a broad slightly right-of-center broken shimmering path below the sun; a few highlights, no giant white hotspots. Natural eye-level perspective, wave ridges become tighter towards the horizon, fully coherent continuous water surface, quiet long low rolling swells moving gently towards camera. Camera shot with high depth of field so water ridges stay detailed and sharp across the bottom, independently detailed, no artificial depth-of-field blur or bokeh. Realistic wave shapes at every scale, delicate and asymmetrical, no tiresome parallel stripes. Reference sensibility is high-end landscape photography shot from the waterline, clean and immersive, calm rather than stormy. Editorial yet naturally lit, exquisite realism. High resolution. No black border, foam walls, exaggerated crest near camera, spray, buildings, coast, lens flare streaks, objects, people, boats, letters, logo, watermark, UI, frame, gradients painted over the scene. Full bleed image only.

## 水下提示词

Create ONE original photographic widescreen 16:9 underwater ocean background plate, part of the same sunset scene as a low waterline photo with a small amber sun near 77% across the image, dark slate-blue waves, cool clean sea. The virtual camera is just below the surface of an open ocean, looking nearly horizontally and very slightly up. The upper third shows the continuously connected underside of a gently heaving surface, clear detailed interwoven ripples of various sizes, deep blue shadow alternating with silver and soft amber specular texture. A warm diffuse patch where the evening sun shines through at x=77% of the width and y=11-20% of the height, with very soft visible shafts slanting into water below, and a subtle patch of diffuse blue light to the far left. The central and lower half grade naturally to a calm deep cobalt and ink-blue volume, slight teal hints, with ample negative space in the left center for white website text added separately. Natural attenuation of light underwater, restrained contrast, plausible wave refraction with no structural mesh visible. The surface reflects the light like natural water seen from below, not ice or glass, no exposed air or horizontal hard separation, no swimming-pool caustic grid. Minimal few fine particles only if physically needed, clear and pure water. High detail and crisp, natural editorial underwater photography. No marine life, no diver, no bubbles, no bottom, no coral, no rock, no large shapes, no lens distortion, no writing, no watermark, no UI, no border. Full bleed image only.

# 早期实拍预览素材

- 来源为 Frank Litschel 的 [Dynamic Ocean Waves and Underwater Motion](https://www.pexels.com/video/dynamic-ocean-waves-and-underwater-motion-40565060/)，按 [Pexels 许可](https://www.pexels.com/license/)剪辑使用。
- `wave-dive.mp4` 从同一次涌浪中取 9.88 秒起的连续片段，统一调色、去音轨，编码为 2560 × 1440、30 fps 的 H.264，约 7.9 MB。短关键帧间隔用于滚动定位，faststart 用于首屏加载。
- `wave-surface.webp` 与 `wave-underwater.webp` 来自成片，供视频加载中和减少动态效果模式使用。段落边界见 `src/prototype/oceanMedia.ts`。

# 2026-10-26 原型记录

当时默认使用实时三维海洋，海面与水下图片用作环境光照参考及错误回退。以下保留静态阶段的素材记录和生成提示词。

# V1.0 海洋素材状态

当前是**有意保留的静态素材回退**，不是电影级转场成品。没有把网页录屏（包括裁切后的录屏）接入背景。

现有素材：内置 imagegen 生成的无文字海面与水下 WebP，分别为 `surface-poster.webp` 和 `underwater-poster.webp`。生成素材用于原型构图，不是真实项目成果或实拍地点。不依赖外部图床。海面初稿经过一次编辑以降低地平线并增加天空。

缺少素材：可商用、无网页文字和控件、同一镜头连续从日落海面穿越浪脊到水下的高质量 MP4。建议至少 1920×1080、H.264、静音，并针对滚动定位设置较短关键帧间隔。海面与水下段须具有可循环的接点。

接入位置：`src/prototype/oceanMedia.ts`。把 `film` 从 null 改为 `/media/ocean/ocean-film.mp4`，再按实际镜头调整三个时间区间。默认海面 0–5 秒、穿越 5–10 秒、水下 10–15 秒。真实连续转场由视频承载，没有 CSS 假波浪替代。

当前回退在滚动到约 64% 时切换到水下静态封面，仅用于比较固定文字和水下构图；这次静态切换**不是已经完成的穿水转场**。播放控件明确禁用并说明缺少素材。正式视频开启后，环境播放、暂停、循环与滚动 seek 分开控制。媒体加载失败仍回到静态封面。

## 原始生成提示词（内置 imagegen）

### 海面
Create a photorealistic cinematic ocean sunset background plate, landscape 16:9, NO text, no logo, no interface. Fixed eye-level camera floating just above ocean surface. Composition must be precise: horizon at 66% of image height; upper TWO THIRDS soft pale cornflower blue sky, small wispy ivory cumulus clouds catching peach-gold light, not dramatic storm. Sun low at x78% and y61%, luminous natural warm golden glow, long realistic reflected path in sea beneath it. Bottom third navy-blue open ocean, detailed organic small rolling waves in close foreground, wet silvery blue ridges and naturally dark troughs. Left upper sky quiet open blue for overlaid navy editorial typography. Expansive, tranquil, expensive photographic realism. No shore, no rocks, no land, no people, no boats, no fantasy objects. Fine natural optical softness at near-camera water. Match high-end ocean brand film at sunset, not tropical travel footage, no huge surf, no oversized sun, no watermark.

### 水下
Create a photorealistic cinematic UNDERWATER ocean background plate, landscape 16:9, NO text, no logo, no interface. Camera about 1 metre below the surface looking horizontally and gently up, same late afternoon golden sun at upper-right x78%. Upper 45% of frame shows intricate rippling underside of the actual sea surface, blue silver reflections and a concentrated naturally warm golden sunlight reflection at upper right. The rest is clear deep ocean blue and teal volume, naturally luminous shafts of sunlight falling diagonally down from upper right, deepening to dark navy near bottom. Left upper-middle relatively open water for overlaid editorial type. Quiet credible scale, highly realistic water refraction and caustic reflections, restrained sparse suspended natural matter, no fish, no scuba divers, no seabed, no buildings, no typography, no graphic wave lines, no neon particles, no fantasy glow. Same photographic light and camera angle as an above-water sunset at sea transitioning continuously underwater.

### 海面定向编辑
Edit this ocean background plate ONLY to lower the horizontal ocean horizon to exactly 66% of the image height (currently around 58%). Preserve 16:9 aspect ratio. Sky must occupy the upper two thirds, ocean only lower one third. Move sun along with horizon, keep its x position at 80%, now sun center y62%. Add more softly scattered ivory clouds across the upper blue sky so it has the delicately clouded soft blue and peach sunset mood of a luxury ocean film. Maintain realistic natural small waves, long reflections and photographic rendering. No text, no logos, no people, no land. Do not crop out the sky. Main change is lower horizon and more sky.

