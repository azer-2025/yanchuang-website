import { useState } from 'react'
// The camera must be fixed. Each cell is the central 70% of a marked bay.
async function pixels(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error()
  const bitmap = await createImageBitmap(file)
  const canvas = document.createElement('canvas')
  canvas.width = 360
  canvas.height = 180
  const ctx = canvas.getContext('2d')!
  ctx.drawImage(bitmap, 0, 0, 360, 180)
  bitmap.close()
  return ctx.getImageData(0, 0, 360, 180).data
}
export function Detection({ apply }: { apply: (occupied: number[]) => void }) {
  const [empty, setEmpty] = useState<File>(),
    [frame, setFrame] = useState<File>(),
    [message, notify] = useState('')
  async function detect() {
    if (!empty || !frame) return
    try {
      const [a, b] = await Promise.all([pixels(empty), pixels(frame)])
      const found: number[] = []
      for (let i = 0; i < 12; i++) {
        let changed = 0
        for (let y = 14; y < 76; y++)
          for (let x = 9; x < 51; x++) {
            const k = 4 * ((Math.floor(i / 6) * 90 + y) * 360 + (i % 6) * 60 + x)
            if (Math.abs(a[k] - b[k]) + Math.abs(a[k + 1] - b[k + 1]) + Math.abs(a[k + 2] - b[k + 2]) > 120)
              changed++
          }
        if (changed > 42 * 62 * 0.22) found.push(i)
      }
      apply(found)
      notify('检测到 ' + found.length + ' 个变化车位，已更新引导地图。')
    } catch {
      notify('请使用可读取的图片，每张不超过 8 MB。')
    }
  }
  return (
    <details>
      <summary style={{ cursor: 'pointer' }}>导入双帧图片识别</summary>
      <div className="stack">
        <p>
          使用相同机位和光照的俯视照片，裁切到两排各六个等宽车位。通过画面差异估算占用，阴影可能造成误判。图片仅在本机处理。
        </p>
        <label>
          空场参考图
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setEmpty(e.target.files?.[0])}
          />
        </label>
        <label>
          当前监控图
          <input
            type="file"
            accept="image/jpeg,image/png,image/webp"
            onChange={(e) => setFrame(e.target.files?.[0])}
          />
        </label>
        <button disabled={!empty || !frame} onClick={detect}>
          识别并更新车位
        </button>
        {message && <p>{message}</p>}
      </div>
    </details>
  )
}
