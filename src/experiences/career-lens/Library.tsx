import { useState, useRef, useEffect } from 'react'
import {
  Plus,
  Download,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  Upload,
  X,
  Trash2,
  Pencil,
  ChevronDown,
} from 'lucide-react'
import { columns, enums, fmt, keys, type Job, download, validate, importCSV } from './model'
export function Select({
  label,
  options,
  value,
  onChange,
}: {
  label: string
  options: string[]
  value: string
  onChange: (s: string) => void
}) {
  return (
    <label className="cl-select">
      <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <ChevronDown size={14} />
    </label>
  )
}
export function Library({
  rows,
  all,
  update,
  manage,
  reset,
  focus,
}: {
  rows: Job[]
  all: Job[]
  update: (data: Job[]) => void
  manage: boolean
  reset: () => void
  focus: (j: Job) => void
}) {
  const [page, setPage] = useState(0),
    [sort, order] = useState<keyof Job>('month'),
    [asc, reverse] = useState(false)
  const [selected, select] = useState<Job>(),
    [edit, editing] = useState(false),
    [error, warn] = useState(''),
    [notice, notify] = useState('')
  const modal = useRef<HTMLDialogElement>(null),
    file = useRef<HTMLInputElement>(null)
  const [education, edu] = useState('全部学历'),
    [experience, exp] = useState('全部经验')
  const list = rows
    .filter(
      (j) =>
        (education === '全部学历' || education === j.degree) &&
        (experience === '全部经验' || experience === j.exp),
    )
    .sort(
      (a, b) => String(a[sort]).localeCompare(String(b[sort]), 'zh-CN', { numeric: true }) * (asc ? 1 : -1),
    )
  const max = Math.max(1, Math.ceil(list.length / 10)),
    current = Math.min(page, max - 1)
  useEffect(() => setPage(0), [rows, education, experience])
  function open(j: Job, draft = false) {
    warn('')
    select(j)
    editing(draft)
    modal.current?.showModal()
  }
  function save(j: Job) {
    const message = validate(j)
    if (message) {
      warn(message)
      return
    }
    const next = { ...j, id: j.id || crypto.randomUUID() }
    update(j.id ? all.map((x) => (x.id === j.id ? next : x)) : [next, ...all])
    if (!j.id) focus(next)
    edu('全部学历')
    exp('全部经验')
    notify('已保存「' + j.role + '」，相关统计已更新。')
    modal.current?.close()
  }
  async function load(f: File) {
    try {
      if (f.size > 3 * 1024 * 1024) throw Error('文件不能超过 3 MB')
      const { added, skipped } = importCSV(await f.text(), all)
      if (added.length) update([...added, ...all])
      notify('已导入 ' + added.length + ' 条，跳过 ' + skipped + ' 条重复记录。')
    } catch (e) {
      notify(e instanceof Error ? e.message : '未能读取文件')
    }
  }
  return (
    <section className="cl-panel">
      <div className="cl-flex">
        <h2>
          {manage ? '招聘数据集' : '招聘岗位'} <small>{fmt(list.length)} 条</small>
        </h2>
        <div className="cl-tools">
          {!manage && (
            <>
              <Select
                label="学历"
                options={['全部学历', ...enums.degree!]}
                value={education}
                onChange={edu}
              />
              <Select label="经验" options={['全部经验', ...enums.exp!]} value={experience} onChange={exp} />
            </>
          )}
          <button className="cl-btn" disabled={!list.length} onClick={() => download(list)}>
            <Download size={16} />
            导出 CSV
          </button>
          {manage && (
            <>
              <button className="cl-btn" onClick={() => file.current?.click()}>
                <Upload size={16} />
                导入
              </button>
              <input
                ref={file}
                type="file"
                accept=".csv"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (f) void load(f)
                  e.target.value = ''
                }}
              />
              <button
                className="cl-btn primary"
                onClick={() =>
                  open(
                    {
                      ...all[0],
                      id: '',
                      city: '上海',
                      month: '2026-12',
                      role: '',
                      company: '',
                      degree: '本科',
                      exp: '应届',
                      kind: '民营企业',
                      field: '技术研发',
                      major: '软件工程',
                      skills: '',
                      pay: 12000,
                      count: 1,
                    },
                    true,
                  )
                }
              >
                <Plus size={16} />
                新增岗位
              </button>
            </>
          )}
        </div>
      </div>
      {manage && (
        <p>
          仅在此浏览器会话中修改。支持 2026 年、已有城市及分类，每次最多 5,000 行 UTF-8
          CSV。导入会去除首尾空格和重复记录。
          <button className="cl-link" onClick={() => download(all.slice(0, 1))}>
            下载模板
          </button>
        </p>
      )}
      {notice && <p role="status">{notice}</p>}
      <div className="cl-table">
        <table>
          <thead>
            <tr>
              {(['role', 'city', 'degree', 'exp', 'count', 'pay', 'month'] as const).map((key) => (
                <th key={key}>
                  <button
                    onClick={() => {
                      order(key)
                      reverse(sort === key ? !asc : false)
                      setPage(0)
                    }}
                  >
                    {columns[key]}
                    {sort === key ? asc ? ' ↑' : ' ↓' : <ArrowUpDown size={12} />}
                  </button>
                </th>
              ))}
              <th>操作</th>
            </tr>
          </thead>
          <tbody>
            {list.slice(current * 10, current * 10 + 10).map((j) => (
              <tr key={j.id} onClick={() => open(j)}>
                <td>
                  <b>{j.role}</b>
                  <small>{j.company}</small>
                </td>
                <td>{j.city}</td>
                <td>{j.degree}</td>
                <td>{j.exp}</td>
                <td>{j.count}</td>
                <td>¥{fmt(j.pay)}</td>
                <td>{j.month}</td>
                <td>
                  <button
                    className="cl-link"
                    onClick={(e) => {
                      e.stopPropagation()
                      open(j, manage)
                    }}
                  >
                    {manage ? '编辑' : '详情'}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {!list.length ? (
        <div className="cl-empty">
          没有匹配的记录
          <button
            className="cl-btn"
            onClick={() => {
              reset()
              edu('全部学历')
              exp('全部经验')
            }}
          >
            清空筛选
          </button>
        </div>
      ) : (
        <div className="cl-pages">
          <button aria-label="上一页" disabled={!current} onClick={() => setPage(current - 1)}>
            <ChevronLeft size={17} />
          </button>
          {Array.from(
            { length: Math.min(max, 5) },
            (_, i) => i + Math.max(0, Math.min(current - 2, max - 5)),
          ).map((n) => (
            <button key={n} aria-current={current === n ? 'page' : undefined} onClick={() => setPage(n)}>
              {n + 1}
            </button>
          ))}
          <button aria-label="下一页" disabled={current === max - 1} onClick={() => setPage(current + 1)}>
            <ChevronRight size={17} />
          </button>
          <small>共 {max} 页</small>
        </div>
      )}
      <dialog
        className="cl-detail"
        ref={modal}
        onClose={() => select(undefined)}
        onCancel={(e) => e.stopPropagation()}
        aria-label="岗位详情"
      >
        {selected && (
          <>
            <div className="cl-flex">
              <h2>{edit ? (selected.id ? '编辑岗位' : '新增岗位') : selected.role}</h2>
              <button aria-label="关闭详情" onClick={() => modal.current?.close()}>
                <X />
              </button>
            </div>
            {edit ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault()
                  save(selected)
                }}
              >
                <div className="cl-form">
                  {keys.map((k) => (
                    <label key={k}>
                      {columns[k]}
                      {enums[k] ? (
                        <Select
                          label={columns[k]}
                          value={String(selected[k])}
                          options={enums[k]!}
                          onChange={(value) => select({ ...selected, [k]: value })}
                        />
                      ) : (
                        <input
                          required
                          value={selected[k]}
                          maxLength={90}
                          type={k === 'pay' || k === 'count' ? 'number' : 'text'}
                          onChange={(e) =>
                            select({
                              ...selected,
                              [k]: e.target.type === 'number' ? Number(e.target.value) : e.target.value,
                            })
                          }
                        />
                      )}
                    </label>
                  ))}
                </div>
                {error && <p role="alert">{error}</p>}
                <div className="cl-flex">
                  <button type="submit" className="cl-btn primary">
                    保存岗位
                  </button>
                  {selected.id && (
                    <button
                      type="button"
                      className="cl-btn"
                      onClick={() => {
                        if (confirm('确认删除此条招聘记录？')) {
                          update(all.filter((j) => j.id !== selected.id))
                          notify('已删除岗位')
                          modal.current?.close()
                        }
                      }}
                    >
                      <Trash2 size={15} />
                      删除记录
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <>
                <p>
                  {selected.company} · {selected.city}
                </p>
                <h2>¥{fmt(selected.pay)} / 月</h2>
                <dl>
                  {keys
                    .filter((k) => !['role', 'pay', 'company', 'city'].includes(k))
                    .map((k) => (
                      <div key={k}>
                        <dt>{columns[k]}</dt>
                        <dd>{selected[k]}</dd>
                      </div>
                    ))}
                </dl>
                {manage && (
                  <button className="cl-btn" onClick={() => editing(true)}>
                    <Pencil size={15} />
                    编辑
                  </button>
                )}
              </>
            )}
          </>
        )}
      </dialog>
    </section>
  )
}
