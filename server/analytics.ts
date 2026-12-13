import {HttpException} from '@nestjs/common'
import {z} from 'zod'
import {pageNames,topics,type Report} from '../src/analyticsSchema'
import {parse} from './content'
import {pool} from './store'

const visitor=z.string().regex(/^[a-f0-9]{32}$/)
const action=z.enum(['view','click','qr'])
const event=z.union([
 z.strictObject({visitor,kind:action,page:z.enum(Object.keys(pageNames).filter(p=>p!=='detail'))}),
 z.strictObject({visitor,kind:action,page:z.literal('detail'),project:z.string().regex(/^[a-zA-Z0-9_-]{1,120}$/)}),
 z.strictObject({visitor,kind:z.literal('search'),page:z.literal('library'),topic:z.enum(topics),empty:z.boolean()})
])
const today="(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Shanghai')::date"
const prune=()=>pool.query(`DELETE FROM analytics_daily WHERE day<${today}-29`)

export async function initAnalytics(){
 // No event log, IP, user agent, timestamp, free-form text or cross-day identifier.
 await pool.query(`CREATE TABLE IF NOT EXISTS analytics_daily(
  day date NOT NULL, browser bytea NOT NULL, page text NOT NULL, project text NOT NULL, topic text NOT NULL,
  views int NOT NULL, clicks int NOT NULL, qr int NOT NULL, searches int NOT NULL, empty int NOT NULL,
  PRIMARY KEY(day,browser,page,project,topic))`)
 await prune()
 setInterval(()=>void prune().catch(()=>console.warn('统计数据清理未完成')),3600000).unref()
}

// Process-wide ceiling avoids storing IP-based rate-limit keys. Also cap a single row's contribution.
let minute=0,requests=0
export async function recordAnalytics(body:unknown){
 const now=Math.floor(Date.now()/60000)
 if(now!==minute){requests=0;minute=now}
 if(++requests>600)throw new HttpException('请求过于频繁',429)
 const input=parse(event,body)
 const kind=input.kind
 const project='project' in input?input.project:''
 const topic=input.kind==='search'?input.topic:''
 await pool.query(`INSERT INTO analytics_daily AS a(day,browser,page,project,topic,views,clicks,qr,searches,empty)
  SELECT ${today},sha256(convert_to(${today}::text || ':' || $1::text,'UTF8')),$2,$3,$4,$5,$6,$7,$8,$9
  WHERE $3::text='' OR EXISTS(SELECT 1 FROM projects WHERE id=$3 AND status='published')
  ON CONFLICT(day,browser,page,project,topic) DO UPDATE SET
   views=a.views+excluded.views,clicks=a.clicks+excluded.clicks,qr=a.qr+excluded.qr,
   searches=a.searches+excluded.searches,empty=a.empty+excluded.empty
  WHERE a.views+a.clicks+a.qr+a.searches<500`,
  [input.visitor,input.page,project,topic,Number(kind==='view'),Number(kind==='click'),Number(kind==='qr'),
   Number(kind==='search'),Number(input.kind==='search'&&input.empty)])
 return {ok:true}
}

export async function analyticsReport(raw:unknown):Promise<Report>{
 const {days}=parse(z.strictObject({days:z.enum(['1','7','30']).default('7')}),raw)
 // A single statement keeps all tables consistent while events are arriving.
 const result=await pool.query(`WITH metrics AS (
   SELECT * FROM analytics_daily WHERE day BETWEEN ${today}-($1::int-1) AND ${today}
  ), daily AS (
   SELECT to_char(d,'YYYY-MM-DD') AS day,count(DISTINCT browser) FILTER(WHERE views>0) visitors,
    coalesce(sum(views),0) views,coalesce(sum(views) FILTER(WHERE page='detail'),0) details,
    coalesce(sum(clicks),0) clicks,coalesce(sum(qr),0) qr,coalesce(sum(searches),0) searches,coalesce(sum(empty),0) empty
   FROM (SELECT ${today}-n d FROM generate_series(0,$1::int-1) AS n) calendar
   LEFT JOIN metrics m ON m.day=d GROUP BY d
  ), pages AS (
   SELECT m.page,m.project,p.content->>'title' title,sum(views) views,sum(clicks) clicks,sum(qr) qr,
    count(*) FILTER(WHERE views>0) visitors,count(*) FILTER(WHERE views>0 AND clicks>0) converted
   FROM metrics m LEFT JOIN projects p ON m.project=p.id
   WHERE topic='' GROUP BY m.page,m.project,p.content->>'title'
  ), terms AS (
   SELECT topic,sum(searches) searches,sum(empty) empty FROM metrics WHERE topic<>'' GROUP BY topic
  )
  SELECT (SELECT json_agg(daily ORDER BY day DESC) FROM daily) daily,
   coalesce((SELECT json_agg(pages ORDER BY views DESC,page,project) FROM pages),'[]') pages,
   coalesce((SELECT json_agg(terms ORDER BY searches DESC,topic) FROM terms),'[]') terms`,[Number(days)])
 return result.rows[0]
}