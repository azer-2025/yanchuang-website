import { useState } from 'react'
import { type Job, metrics, group, fmt, months, disciplines, degrees, forecast } from './model'
import { Panel, Trend, Bars, CityMap, Segments } from './Charts'
import { Select } from './Library'
export type Drill = (key: keyof Job, value: string, city?: string) => void
export function Explore({
  tab,
  rows,
  drill,
  series,
}: {
  tab: number
  rows: Job[]
  drill: Drill
  series: number[][]
}) {
  const [metric, choose] = useState(0),
    [major, pick] = useState(disciplines[0]),
    [degree, set] = useState('本科'),
    [skills, change] = useState<string[]>([])
  const [compare, select] = useState<string[]>([])
  function chart(title: string, key: keyof Job, pay = false) {
    const data = group(rows, key)
      .map((x) => ({ ...x, count: pay ? x.pay : x.count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12)
    return (
      <Panel title={title}>
        <Bars rows={data} unit={pay ? '元' : '人'} choose={(v) => drill(key, v)} />
      </Panel>
    )
  }
  if (tab === 1) {
    const tags = new Map<string, number>()
    for (const row of rows)
      for (const skill of new Set(row.skills.split(/[、,，\s]+/).filter(Boolean)))
        tags.set(skill, (tags.get(skill) ?? 0) + row.count)
    return (
      <div className="cl-pair">
        {chart('岗位需求前十二名', 'role')}
        <div className="cl-stack">
          {chart('各职类招聘规模', 'field')}
          <Panel title="高频技能">
            <div className="cl-tags">
              {[...tags]
                .sort((a, b) => b[1] - a[1])
                .slice(0, 16)
                .map(([skill, count], i) => (
                  <button
                    key={skill}
                    style={{ fontSize: Math.max(13, 20 - i) }}
                    onClick={() => drill('skills', skill)}
                  >
                    {skill} · {count}
                  </button>
                ))}
            </div>
          </Panel>
        </div>
      </div>
    )
  }
  if (tab === 2) {
    const bins = [0, 8000, 12000, 16000, 20000, 25000]
    return (
      <>
        <div className="cl-pair">
          {chart('学历与平均月薪', 'degree', true)}
          {chart('工作经验与平均月薪', 'exp', true)}
        </div>
        <Panel title="月薪区间分布">
          <div className="cl-hist">
            {bins.map((from, i) => {
              const count = metrics(rows.filter((j) => j.pay >= from && j.pay < (bins[i + 1] || Infinity)))[0]
              return (
                <button
                  key={from}
                  disabled={!count}
                  onClick={() => drill('pay', from + ':' + (bins[i + 1] || ''))}
                >
                  <b>{fmt(count)} 人</b>
                  <i style={{ height: Math.max(1, (count / metrics(rows)[0]) * 190) + 'px' }} />
                  {i === 0 ? '8k 以下' : i === 5 ? '25k 以上' : from / 1000 + '–' + bins[i + 1] / 1000 + 'k'}
                </button>
              )
            })}
          </div>
          <p>含下限，不含上限。点击柱形查看岗位明细。</p>
        </Panel>
      </>
    )
  }
  if (tab === 3) {
    const towns = group(rows, 'city'),
      names = towns.map((x) => x.name)
    return (
      <>
        <div className="cl-pair">
          <Panel title="城市就业热力分布">
            <CityMap jobs={rows} choose={(s) => drill('city', s)} />
            <p>按城市经纬度示意，光圈面积表示招聘人数。点击城市查看岗位。</p>
          </Panel>
          {chart('城市招聘排行', 'city')}
        </div>
        <Panel title="城市对比">
          <div className="cl-pair">
            {[0, 1].map((i) => {
              const first = towns.find((x) => x.name === compare[0]) || towns[0]
              const stats =
                i === 0
                  ? first
                  : towns.find((x) => x.name === compare[1] && x !== first) || towns.find((x) => x !== first)
              return stats ? (
                <div key={i} className="cl-stack">
                  <Select
                    label={'对比城市 ' + (i + 1)}
                    options={i ? names.filter((n) => n !== first.name) : names}
                    value={stats.name}
                    onChange={(s) => {
                      const copy = compare.slice()
                      copy[i] = s
                      select(copy)
                    }}
                  />
                  <b>
                    {fmt(stats.count)} 人　均薪 ¥{fmt(stats.pay)}　{stats.companies} 家企业
                  </b>
                  <Bars
                    rows={group(stats.set, 'field')}
                    choose={(field) => drill('field', field, stats.name)}
                  />
                </div>
              ) : (
                <p key={i}>选择全部城市即可跨城比较。</p>
              )
            })}
          </div>
        </Panel>
      </>
    )
  }
  if (tab === 4)
    return (
      <div className="cl-pair">
        {chart('招聘企业前十二名', 'company')}
        <div className="cl-stack">
          {chart('企业性质与招聘需求', 'kind')}
          {chart('企业性质与平均月薪', 'kind', true)}
        </div>
      </div>
    )
  if (tab === 5) {
    const history = series.slice(-6).map((x) => x[metric]),
      future = forecast(history),
      last = Number(months[series.length - 1].slice(-2))
    return (
      <Panel
        title="未来三个月趋势估算"
        actions={<Segments items={['招聘人数', '平均月薪']} index={metric} choose={choose} />}
      >
        {history.length < 4 || series.slice(-6).some((x) => !x[0]) ? (
          <p>需要至少连续四个月的有效样本。请调整月份或筛选范围。</p>
        ) : (
          <>
            <Trend
              series={history}
              labels={history.map((_, i) => last - history.length + i + 1 + '月')}
              unit={metric ? '元' : '人'}
            />
            <div className="cl-pair">
              {future.map((v, i) => (
                <div className="cl-pred" key={i}>
                  预计 {((last + i) % 12) + 1} 月 · {fmt(v)} {metric ? '元' : '人'}
                </div>
              ))}
            </div>
            <p>
              上图为最近 {history.length}{' '}
              个月的历史样本。预测采用最小二乘线性趋势外推，未校正招聘季节性，仅用于演示。
            </p>
          </>
        )}
      </Panel>
    )
  }
  const tags = [...new Set(rows.flatMap((j) => j.skills.split(/[、,，\s]+/).filter(Boolean)))].slice(0, 32)
  const results = rows
    .filter((j) => degrees.indexOf(degree) >= degrees.indexOf(j.degree) && j.exp === '应届')
    .map((j) => {
      const hit = skills.filter((x) => j.skills.split(/[、,，\s]+/).includes(x))
      return {
        j,
        hit,
        score: (j.major === major ? 50 : 0) + Math.round((hit.length / Math.max(skills.length, 1)) * 50),
      }
    })
    .filter((x) => x.score)
    .sort((a, b) => b.score - a.score || b.j.pay - a.j.pay)
  return (
    <div className="cl-pair">
      <Panel title="我的求职条件">
        <Select label="专业" value={major} options={disciplines} onChange={pick} />
        <Select label="最高学历" value={degree} options={degrees} onChange={set} />
        <h3>掌握的技能</h3>
        <div className="cl-tags">
          {tags.map((k) => (
            <button
              key={k}
              aria-pressed={skills.includes(k)}
              onClick={() => change(skills.includes(k) ? skills.filter((x) => x !== k) : [...skills, k])}
            >
              {k}
            </button>
          ))}
        </div>
        <p>仅推荐满足学历要求的应届岗位。专业匹配加 50 分，技能按所选技能命中比例计入另外 50 分。</p>
      </Panel>
      <Panel title="推荐岗位">
        {results.slice(0, 8).map(({ j, score, hit }) => (
          <button key={j.id} className="cl-match" onClick={() => drill('id', j.id)}>
            <b>
              {j.role} · {j.city}
            </b>
            <em>{score} 分</em>
            <small>
              {j.company} · ¥{fmt(j.pay)} / 月
            </small>
            <small>
              {j.major === major ? '专业匹配 ' : ''}
              {hit.join(' · ')}
            </small>
          </button>
        ))}
        {!results.length && <p>没有符合条件的应届岗位，请调整专业、技能或城市。</p>}
      </Panel>
    </div>
  )
}
