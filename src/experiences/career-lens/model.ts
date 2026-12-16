export const cities = [
  '上海',
  '北京',
  '深圳',
  '杭州',
  '广州',
  '成都',
  '南京',
  '武汉',
  '西安',
  '重庆',
  '苏州',
  '长沙',
]
export const locations = [
  [121.47, 31.23],
  [116.41, 39.9],
  [114.06, 22.54],
  [120.15, 30.27],
  [113.27, 23.13],
  [104.07, 30.57],
  [118.8, 32.06],
  [114.31, 30.59],
  [108.94, 34.34],
  [106.55, 29.56],
  [120.59, 31.3],
  [112.94, 28.23],
]
export const disciplines = ['软件工程', '数据科学', '电子信息', '机械工程', '视觉传达', '经济管理']
export const fields = ['技术研发', '数据智能', '智能制造', '产品设计', '商业运营']
export const degrees = ['大专', '本科', '硕士']
export const experiences = ['应届', '1–3 年', '3–5 年']
export const ownership = ['民营企业', '国有企业', '外资企业']
export const months = Array.from({ length: 12 }, (_, i) => '2026-' + String(i + 1).padStart(2, '0'))
export type Job = {
  id: string
  month: string
  city: string
  company: string
  kind: string
  field: string
  role: string
  major: string
  degree: string
  exp: string
  pay: number
  count: number
  skills: string
}
const roles: [string, number, number, number, string][] = [
  ['Java 后端工程师', 0, 0, 14500, 'Java Spring SQL'],
  ['前端开发工程师', 0, 0, 13900, 'React TypeScript CSS'],
  ['软件测试工程师', 0, 0, 10300, 'Python Linux SQL'],
  ['嵌入式工程师', 0, 2, 13200, 'C++ STM32 Linux'],
  ['数据分析师', 1, 1, 12800, 'SQL Python Tableau'],
  ['机器学习工程师', 1, 1, 19000, 'Python PyTorch SQL'],
  ['大数据工程师', 1, 1, 15800, 'Spark Java SQL'],
  ['机械设计工程师', 2, 3, 10500, 'CAD SolidWorks 制图'],
  ['自动化工程师', 2, 2, 11900, 'PLC 电气设计 CAD'],
  ['交互设计师', 3, 4, 11200, 'Figma 原型设计 用户研究'],
  ['产品经理', 3, 5, 13200, '需求分析 原型设计 SQL'],
  ['市场运营', 4, 5, 9100, 'Excel 市场分析 文案'],
  ['财务分析师', 4, 5, 10800, 'Excel 财务分析 SQL'],
]
export function sample() {
  const result: Job[] = []
  const firms = [
    '星屿',
    '云帆',
    '远见',
    '澄海',
    '九章',
    '新航',
    '知行',
    '南辰',
    '启明',
    '墨川',
    '山海',
    '千寻',
    '青禾',
    '瀚宇',
    '松林',
    '天际',
  ]
  let seed = 6235
  const rand = () => (seed = (seed * 16807) % 2147483647) / 2147483647
  for (const [m, month] of months.entries()) {
    for (const [c, city] of cities.entries()) {
      const demand = [0.58, 0.65, 0.92, 0.83, 0.72, 0.81, 0.7, 0.89, 1.26, 1.09, 0.96, 1.18][m]
      const size = Math.round((31 - c * 1.71) * (0.77 + demand * 0.36))
      for (let k = 0; k < size; k++) {
        const [role, f, d, base, skills] = roles[Math.floor(rand() * roles.length)]
        const firm = Math.floor(rand() * (8 + Math.floor(m / 3) + 1))
        const degree = rand() < 0.17 ? 2 : rand() < 0.2 ? 0 : 1
        const exp = rand() < 0.64 ? 0 : rand() < 0.73 ? 1 : 2
        result.push({
          id: 'CL' + String(result.length + 1).padStart(5, '0'),
          month,
          city,
          company: city + firms[firm] + ['科技', '智能', '工业', '创意', '商业'][f],
          kind: ownership[firm % 3],
          role,
          field: fields[f],
          major: disciplines[d],
          degree: degrees[degree],
          exp: experiences[exp],
          pay:
            Math.round(
              (base * (1.06 - c * 0.029 + 0.019 * m + rand() * 0.24) + exp * 1700 + degree * 950 - 2400) /
                100,
            ) * 100,
          count: Math.round((5 + rand() * 26) * demand * (1.35 - c * 0.045)),
          skills,
        })
      }
    }
  }
  return result
}
export const fmt = (n: number) => n.toLocaleString('zh-CN')
export function metrics(rows: Job[]) {
  const total = rows.reduce((n, x) => n + x.count, 0)
  return [
    total,
    total ? Math.round(rows.reduce((n, x) => n + x.pay * x.count, 0) / total) : 0,
    new Set(rows.map((x) => x.company)).size,
    rows.length,
  ]
}
export function group(rows: Job[], key: keyof Job) {
  const groups = new Map<string, Job[]>()
  for (const row of rows) {
    const k = String(row[key])
    if (!groups.has(k)) groups.set(k, [])
    groups.get(k)!.push(row)
  }
  return [...groups]
    .map(([name, set]) => {
      const [count, pay, companies, n] = metrics(set)
      return { name, count, pay, companies, n, set }
    })
    .sort((a, b) => b.count - a.count)
}
export function forecast(series: number[]) {
  if (series.length < 2) return []
  const mean = series.reduce((n, x) => n + x, 0) / series.length,
    mid = (series.length - 1) / 2
  const slope =
    series.reduce((n, x, i) => n + (i - mid) * (x - mean), 0) /
    series.reduce((n, _, i) => n + (i - mid) ** 2, 0)
  return [1, 2, 3].map((i) => Math.max(0, Math.round(mean + (mid + i) * slope)))
}
export const columns = {
  month: '月份',
  city: '城市',
  company: '企业',
  kind: '企业性质',
  field: '职类',
  role: '岗位',
  major: '专业',
  degree: '学历',
  exp: '经验',
  pay: '月薪',
  count: '招聘人数',
  skills: '技能',
}
export const keys = Object.keys(columns) as (keyof typeof columns)[]
export const enums: Partial<Record<keyof Job, string[]>> = {
  month: months,
  city: cities,
  kind: ownership,
  field: fields,
  major: disciplines,
  degree: degrees,
  exp: experiences,
}
export function validate(j: Job) {
  for (const key of keys) {
    const value = String(j[key]).trim()
    if (
      !value ||
      value.length > 90 ||
      /^[=+@-]|[\r\n]/.test(value) ||
      (enums[key] && !enums[key]!.includes(value))
    )
      return columns[key] + ' 内容无效'
  }
  if (!Number.isInteger(j.pay) || j.pay <= 0 || j.pay > 1000000) return '月薪须为 1 至 1000000 的整数'
  if (!Number.isInteger(j.count) || j.count <= 0 || j.count > 10000) return '招聘人数须为 1 至 10000 的整数'
}
export function download(rows: Job[]) {
  const table = [Object.values(columns), ...rows.map((j) => keys.map((k) => j[k]))]
  const csv = table
    .map((r) => r.map((x) => '"' + String(x).replaceAll('"', '""') + '"').join(','))
    .join('\r\n')
  const a = document.createElement('a')
  a.download = '职见-招聘样本.csv'
  a.href = URL.createObjectURL(new Blob(['\ufeff', csv], { type: 'text/csv;charset=utf-8' }))
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
function parse(line: string) {
  const result: string[] = []
  let field = '',
    quoted = false
  for (let i = 0; i < line.length; i++) {
    const c = line[i]
    if (c === '"') {
      if (quoted && line[i + 1] === '"') {
        field += '"'
        i++
      } else quoted = !quoted
    } else if (!quoted && c === ',') {
      result.push(field.trim())
      field = ''
    } else field += c
  }
  if (quoted) throw Error('引号未闭合')
  return [...result, field.trim()]
}
export function importCSV(text: string, existing: Job[]) {
  const lines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .filter((s) => s.trim())
  if (!lines.length || JSON.stringify(parse(lines[0])) !== JSON.stringify(Object.values(columns)))
    throw Error('表头不匹配，请先下载模板')
  if (lines.length > 5001 || lines.length < 2) throw Error('每次可导入 1 至 5000 条记录')
  const identity = (j: Job) => JSON.stringify(keys.map((k) => j[k]))
  const seen = new Set(existing.map(identity)),
    added: Job[] = []
  for (let i = 1; i < lines.length; i++) {
    const cells = parse(lines[i])
    if (cells.length !== keys.length) throw Error('第 ' + (i + 1) + ' 行列数不符')
    const j = Object.fromEntries(
      keys.map((k, n) => [k, k === 'pay' || k === 'count' ? Number(cells[n]) : cells[n]]),
    ) as Job
    const message = validate(j)
    if (message) throw Error('第 ' + (i + 1) + ' 行：' + message)
    if (!seen.has(identity(j))) {
      seen.add(identity(j))
      added.push({ ...j, id: crypto.randomUUID() })
    }
  }
  return { added, skipped: lines.length - 1 - added.length }
}
