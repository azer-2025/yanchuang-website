import { useState, useMemo, useRef, useEffect } from 'react'
import {
  LayoutDashboard,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  MapPin,
  Building2,
  TrendingUp,
  ScanSearch,
  Database,
  FolderCog,
  PanelLeft,
  Search,
  Download,
  ArrowUpRight,
  ChevronRight,
  CalendarDays,
  Menu,
  X,
  GraduationCap,
} from 'lucide-react'
import { sample, metrics, months, cities, fields, type Job, group, download, columns } from './model'
import { Panel, Indicators, Trend, Segments, Distribution, Bars, Ranking } from './Charts'
import { Select, Library } from './Library'
import { Explore, type Drill } from './Explore'
import './career.css'
const names = [
  '市场概览',
  '岗位分析',
  '薪资分析',
  '城市分析',
  '企业分析',
  '趋势预测',
  '岗位推荐',
  '岗位库',
  '数据管理',
]
const icons = [
  LayoutDashboard,
  BriefcaseBusiness,
  ChartNoAxesCombined,
  MapPin,
  Building2,
  TrendingUp,
  ScanSearch,
  Database,
  FolderCog,
]
const titles = [
  '就业市场概览',
  '岗位与技能需求',
  '薪资分析',
  '城市就业分析',
  '企业招聘分析',
  '就业趋势预测',
  '专业匹配与岗位推荐',
  '岗位库',
  '数据管理',
]
const pages = ['overview', 'roles', 'pay', 'cities', 'companies', 'forecast', 'match', 'jobs', 'data']
function initialPage() {
  return Math.max(0, pages.indexOf(new URL(location.href).searchParams.get('module') || ''))
}
export default function CareerLens() {
  const [tab, page] = useState(initialPage),
    [collapsed, collapse] = useState(false),
    [mobile, menu] = useState(false)
  const [data, update] = useState(sample),
    [city, setCity] = useState('全部城市'),
    [field, setField] = useState('全部职类'),
    [period, month] = useState(11),
    [metric, choose] = useState(0)
  const [filter, apply] = useState<[keyof Job, string]>(),
    [term, search] = useState(''),
    [q, query] = useState('')
  const article = useRef<HTMLElement>(null)
  const coarse = useMemo(
    () =>
      data.filter(
        (j) => (city === '全部城市' || city === j.city) && (field === '全部职类' || field === j.field),
      ),
    [data, city, field],
  )
  const rows = useMemo(() => coarse.filter((j) => j.month === months[period]), [coarse, period])
  const series = useMemo(
    () => months.slice(0, period + 1).map((m) => metrics(coarse.filter((j) => j.month === m))),
    [coarse, period],
  )
  const list = useMemo(
    () =>
      (tab === 8 ? data : rows).filter((j) => {
        if (q && ![j.company, j.role, j.skills, j.city].join(' ').toLowerCase().includes(q.toLowerCase()))
          return false
        if (!filter || tab === 8) return true
        const [key, v] = filter
        if (key === 'pay') {
          const [a, b] = v.split(':')
          return j.pay >= +a && (!b || j.pay < +b)
        }
        if (key === 'skills') return j.skills.split(/[、,，\s]+/).includes(v)
        return j[key] === v
      }),
    [tab, data, filter, q, rows],
  )
  function go(n: number) {
    page(n)
    menu(false)
    apply(undefined)
    search('')
    query('')
    article.current?.scrollTo(0, 0)
    const url = new URL(location.href)
    if (url.searchParams.get('system') === 'jobs') {
      url.searchParams.set('module', pages[n])
      history.replaceState(history.state, '', url)
    }
  }
  const drill: Drill = (key, value, town) => {
    go(7)
    if (town) setCity(town)
    apply([key, value])
  }
  function clear() {
    setCity('全部城市')
    setField('全部职类')
    apply(undefined)
    search('')
    query('')
  }
  function find() {
    go(tab === 8 ? 8 : 7)
    query(term.trim())
    search(term.trim())
  }
  useEffect(() => {
    if (mobile) {
      function close(e: KeyboardEvent) {
        if (e.key === 'Escape') {
          e.preventDefault()
          menu(false)
        }
      }
      document.addEventListener('keydown', close)
      return () => document.removeEventListener('keydown', close)
    }
  }, [mobile])
  const detail = filter
    ? filter[0] === 'id'
      ? '推荐岗位'
      : filter[0] === 'pay'
        ? '月薪 ' + filter[1].replace(/:$/, ' 以上').replace(':', ' 至 ') + ' 元'
        : columns[filter[0]] + ' · ' + filter[1]
    : ''
  const more = (n: number) => (
    <button className="cl-link" onClick={() => go(n)}>
      查看全部 <ChevronRight size={14} />
    </button>
  )
  return (
    <div className="cl" data-compact={collapsed} data-menu={mobile}>
      {mobile && <button className="cl-shade" aria-label="关闭导航" onClick={() => menu(false)} />}
      <aside>
        <button className="cl-logo" onClick={() => go(0)} aria-label="职见首页">
          <svg width="36" height="36" viewBox="0 0 36 36">
            <rect width="36" height="36" rx="11" fill="#5067f6" />
            <path d="M9 25v-7m8 7V13m8 12V8" stroke="white" strokeWidth="4.4" strokeLinecap="round" />
          </svg>
          <b>职见</b>
          <span>CareerLens</span>
        </button>
        <nav>
          {names.map((name, i) => {
            const Icon = icons[i]
            return (
              <div key={name}>
                {[0, 5, 7].includes(i) && (
                  <small>{i === 0 ? '市场洞察' : i === 5 ? '智能分析' : '数据中心'}</small>
                )}
                <button
                  title={name}
                  aria-label={name}
                  aria-current={i === tab ? 'page' : undefined}
                  onClick={() => go(i)}
                >
                  <Icon size={19} />
                  <span>{name}</span>
                </button>
              </div>
            )
          })}
        </nav>
        <div className="cl-source">
          <GraduationCap />
          <div>
            高校毕业生招聘<small>2026 年 · 模拟数据</small>
          </div>
        </div>
      </aside>
      <div className="cl-main">
        <header>
          <div className="cl-tools">
            <button aria-label="折叠导航" className="cl-collapse" onClick={() => collapse(!collapsed)}>
              <PanelLeft size={19} />
            </button>
            <button className="cl-menu" aria-label="展开导航" onClick={() => menu(true)}>
              <Menu />
            </button>
            <span className="cl-crumb">
              工作空间 <ChevronRight size={14} />
            </span>
            <b>{names[tab]}</b>
          </div>
          <div className="cl-tools">
            <form
              className="cl-search"
              onSubmit={(e) => {
                e.preventDefault()
                find()
              }}
            >
              <button type="submit" aria-label="搜索">
                <Search size={17} />
              </button>
              <input
                aria-label="搜索岗位"
                placeholder="搜索岗位、企业、技能"
                value={term}
                onChange={(e) => {
                  search(e.target.value)
                  if (tab >= 7) query(e.target.value.trim())
                }}
              />
              {term && (
                <button
                  type="button"
                  aria-label="清除搜索"
                  onClick={() => {
                    search('')
                    query('')
                  }}
                >
                  <X size={15} />
                </button>
              )}
            </form>
            <div className="cl-user">
              <GraduationCap size={20} />
            </div>
          </div>
        </header>
        <article ref={article}>
          <div className="cl-body">
            <div className="cl-flex cl-heading">
              <div>
                <h1>{titles[tab]}</h1>
                <p>
                  {tab === 8
                    ? '管理全部月份的招聘样本'
                    : '高校毕业生招聘 · ' + months[period].replace('-', ' 年 ') + ' 月 · 模拟数据'}
                </p>
              </div>
              {tab !== 8 && (
                <div className="cl-tools">
                  <div className="cl-calendar">
                    <CalendarDays size={16} />
                    <Select
                      label="统计月份"
                      value={months[period]}
                      options={[...months].reverse()}
                      onChange={(s) => month(months.indexOf(s))}
                    />
                  </div>
                  <Select label="城市" options={['全部城市', ...cities]} value={city} onChange={setCity} />
                  <Select label="职类" options={['全部职类', ...fields]} value={field} onChange={setField} />
                  {tab !== 7 && (
                    <button className="cl-btn primary" disabled={!rows.length} onClick={() => download(rows)}>
                      <Download size={16} />
                      导出数据
                    </button>
                  )}
                </div>
              )}
            </div>
            <div className="cl-stack cl-enter" key={tab}>
              {tab >= 7 ? (
                <>
                  {filter && tab === 7 && (
                    <div>
                      <button className="cl-btn" onClick={() => apply(undefined)}>
                        {detail}
                        <X size={14} />
                      </button>
                    </div>
                  )}
                  <Library
                    rows={list}
                    all={data}
                    update={update}
                    manage={tab === 8}
                    reset={clear}
                    focus={clear}
                  />
                </>
              ) : !rows.length ? (
                <div className="cl-empty">
                  当前条件下没有招聘样本
                  <button className="cl-btn" onClick={clear}>
                    重置筛选
                  </button>
                </div>
              ) : tab === 0 ? (
                <>
                  <Indicators series={series} select={(i) => go([1, 2, 4, 7][i])} />
                  <div className="cl-pair cl-wide">
                    <Panel
                      title="招聘市场趋势"
                      actions={<Segments items={['需求人数', '平均月薪']} index={metric} choose={choose} />}
                    >
                      <div className="cl-caption">
                        <i /> {metric ? '平均月薪（元）' : '招聘需求（人）'}
                      </div>
                      <Trend
                        key={period}
                        series={series.map((r) => r[metric])}
                        labels={series.map((_, i) => i + 1 + '月')}
                        unit={metric ? '元' : '人'}
                        select={(i) => {
                          month(i)
                          go(7)
                        }}
                      />
                    </Panel>
                    <Panel
                      title="职类需求分布"
                      actions={
                        <button className="cl-icon" aria-label="岗位分析详情" onClick={() => go(1)}>
                          <ArrowUpRight size={17} />
                        </button>
                      }
                    >
                      <Distribution jobs={rows} choose={(s) => drill('field', s)} />
                    </Panel>
                  </div>
                  <div className="cl-pair cl-wide">
                    <Panel title="热门招聘岗位" actions={more(1)}>
                      <Ranking jobs={rows} choose={(s) => drill('role', s)} />
                    </Panel>
                    <Panel title="城市需求排行" actions={more(3)}>
                      <Bars rows={group(rows, 'city').slice(0, 6)} choose={(s) => drill('city', s)} />
                    </Panel>
                  </div>
                </>
              ) : (
                <Explore tab={tab} rows={rows} drill={drill} series={series} />
              )}
              <small className="cl-note">
                统计口径 · 招聘需求按人数累加，月薪按招聘人数加权，企业按名称去重。仅供功能体验。
              </small>
            </div>
          </div>
        </article>
      </div>
    </div>
  )
}
