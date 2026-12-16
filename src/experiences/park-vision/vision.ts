import { bays, x, y } from './lot'
interface Mat {
  data: Uint8Array
  delete(): void
}
interface CV {
  Mat: new () => Mat
  imread: (el: HTMLCanvasElement) => Mat
  absdiff: (a: Mat, b: Mat, c: Mat) => void
}
let engine: Promise<{ cv: CV }> | undefined
function load() {
  if (!engine)
    engine = new Promise<{ cv: CV }>((resolve, reject) => {
      const script = document.createElement('script')
      script.src = '/media/park-vision/opencv.js'
      const timer = setTimeout(() => reject(new Error('OpenCV 初始化超时，请重试')), 20000)
      script.onerror = () => {
        clearTimeout(timer)
        reject(new Error('识别模块加载失败，请重试'))
      }
      script.onload = () => {
        const api = (window as unknown as { cv: CV & { then?: (cb: (v: CV) => void) => void } }).cv
        const ready = (cv: CV) => {
          clearTimeout(timer)
          resolve({ cv })
        }
        if (api.Mat) ready(api)
        else api.then?.(ready)
      }
      document.head.append(script)
    }).catch((e) => {
      engine = undefined
      throw e
    })
  return engine
}
export async function decode(file: File) {
  if (file.size > 8 * 1024 * 1024) throw Error('每张图片不能超过 8 MB')
  const pic = await createImageBitmap(file).catch(() => {
    throw Error('图片无法读取，请更换文件')
  })
  const canvas = document.createElement('canvas')
  canvas.width = 960
  canvas.height = 600
  canvas.getContext('2d')!.drawImage(pic, 0, 0, 960, 600)
  pic.close()
  return canvas
}
export async function scan(a: HTMLCanvasElement, b: HTMLCanvasElement, custom: boolean) {
  const { cv } = await load()
  const mats: Mat[] = []
  try {
    for (const image of [a, b]) {
      const frame = document.createElement('canvas')
      frame.width = 960
      frame.height = 600
      frame.getContext('2d')!.drawImage(image, 0, 0, 960, 600)
      mats.push(cv.imread(frame))
    }
    const diff = new cv.Mat()
    mats.push(diff)
    cv.absdiff(mats[0], mats[1], diff)
    const pixels = diff.data
    return bays.map((i) => {
      const cx = custom ? 80 + (i % 6) * 160 : x(i),
        cy = custom ? (i < 6 ? 150 : 450) : y(i)
      const w = custom ? 54 : 40,
        h = custom ? 100 : 78
      let changes = 0
      for (let r = cy - h; r < cy + h; r++)
        for (let col = cx - w; col < cx + w; col++) {
          const k = (r * 960 + col) * 4
          if (pixels[k] + pixels[k + 1] + pixels[k + 2] > 90) changes++
        }
      return Math.round((changes * 100) / (4 * w * h))
    })
  } finally {
    mats.forEach((m) => m.delete())
  }
}
