# P2-09 图片自动处理

- 新上传 PNG、JPEG、WebP 在写入数据库前用服务端 FFmpeg 解码，记录显示方向的宽高，生成单帧 WebP（质量 80，最大 640 × 480，不放大）。保留原件和 SHA-256 去重。视频仍按需预览。
- 上传限制 12 MiB、2500 万解码像素。单进程串行处理，上传在共享队列达到 8 项时拒绝，预览上限 48 项；单次转码 15 秒。无效图片返回 400，处理繁忙或程序不可用返回 503。未安装 FFmpeg 时已有原件仍可访问。
- 案例卡片请求原文件地址加 ?variant=card，沿用原件权限；只读缓存，不通过公开请求转码。旧数据、恢复后无缓存时回退原件，后台浏览时可重建预览。老记录不批量回填尺寸。正文和下载仍使用原件。
- 生产和 CI 需预先提供可信 FFmpeg（本机验证 8.1.1，含 libwebp 和 showinfo），路径由 PATH 或 YC_FFMPEG 指定。不接受客户端路径或转码参数。
- 回归：npm run build:server；node --test server/previews.test.cjs；npm run build；node scripts/regression.cjs --api-only（Windows，隔离临时 PostgreSQL）。前者验证合成图尺寸、无放大、清理和异常；后者验证去重、原件不变、发布前后访问和撤销。
