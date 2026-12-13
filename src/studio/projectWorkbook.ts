import {ApiError} from '../request'
import {strToU8,unzipSync,zipSync} from 'fflate'
import type {Case,Category} from '../prototype/model'

const fields=['title','major','category','summary','stack','tags','features'] as const
const headers=['项目标题','专业','分类编号','项目简介','技术栈','标签','功能亮点']
export type SheetRow=Pick<Case,typeof fields[number]>&{row:number}
const main='http://schemas.openxmlformats.org/spreadsheetml/2006/main'
const rel='http://schemas.openxmlformats.org/officeDocument/2006/relationships'
const rels='http://schemas.openxmlformats.org/package/2006/relationships'
const mime='application/vnd.openxmlformats-officedocument.spreadsheetml.'
const MB=1024*1024
class WorkbookError extends ApiError{constructor(message:string){super(message,400)}}
function reject(reason='文件格式不受支持，请使用下载的 .xlsx 模板。'):never{throw new WorkbookError(reason)}

// Use explicit text cells for every value, including strings starting with “=”.
// Excel also interprets literals such as _x0041_ unless their underscore is quoted.
function escape(text:string){
 if(text.length>32767||/[\0-\x08\x0b\x0c\x0e-\x1f\ufffe\uffff\ud800-\udfff]/u.test(text))
  reject('存在 Excel 无法无损表示的单元格，请缩短文本或使用账号页的完整数据导出。')
 return text.replace(/_(?=x[\da-f]{4}_)/gi,'_x005F_').replaceAll('&','&amp;')
  .replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('\r','&#13;')
}
function worksheet(rows:string[][]){
 const cols=rows[0].map((_,i)=>'<col min="'+(i+1)+'" max="'+(i+1)+'" width="'+(i===0||i===3?38:20)+'" customWidth="1"/>')
 const body=rows.map((values,r)=>{
  const cells=values.map((value,c)=>'<c r="'+String.fromCharCode(65+c)+(r+1)+'" t="inlineStr"><is><t xml:space="preserve">'+escape(value)+'</t></is></c>')
  return '<row r="'+(r+1)+'">'+cells.join('')+'</row>'
 })
 return strToU8('<worksheet xmlns="'+main+'"><cols>'+cols.join('')+'</cols><sheetData>'+body.join('')+'</sheetData></worksheet>')
}
export function downloadProjects(categories:Category[],projects?:Case[]){
 const names=new Map(categories.map(k=>[k.id,k.name]))
 const rows=projects?[
  [...headers,'项目编号','方向','分类名称','状态','首页推荐','最近更新'],
  ...projects.map(c=>[...fields.map(k=>c[k]),c.id,c.zone??'',names.get(c.category)??'',c.status==='published'?'已发布':'草稿',c.featured?'是':'否',c.updated])
 ]:[headers]
 const ids=[1,2]
 const files={
  '[Content_Types].xml':strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'+
   '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>'+
   '<Default Extension="xml" ContentType="application/xml"/>'+
   '<Override PartName="/xl/workbook.xml" ContentType="'+mime+'sheet.main+xml"/>'+
   ids.map(i=>'<Override PartName="/xl/worksheets/sheet'+i+'.xml" ContentType="'+mime+'worksheet+xml"/>').join('')+'</Types>'),
  '_rels/.rels':strToU8('<Relationships xmlns="'+rels+'"><Relationship Id="rId1" Type="'+rel+'/officeDocument" Target="xl/workbook.xml"/></Relationships>'),
  'xl/workbook.xml':strToU8('<workbook xmlns="'+main+'" xmlns:r="'+rel+'"><sheets>'+
   '<sheet name="项目" sheetId="1" r:id="rId1"/><sheet name="分类" sheetId="2" r:id="rId2"/></sheets></workbook>'),
  'xl/_rels/workbook.xml.rels':strToU8('<Relationships xmlns="'+rels+'">'+ids.map(i=>
   '<Relationship Id="rId'+i+'" Type="'+rel+'/worksheet" Target="worksheets/sheet'+i+'.xml"/>').join('')+'</Relationships>'),
  'xl/worksheets/sheet1.xml':worksheet(rows),
  'xl/worksheets/sheet2.xml':worksheet([['分类编号','分类名称','方向'],...categories.map(k=>[k.id,k.name,k.zone])])
 }
 const bytes=zipSync(files,{level:3})
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob([new Uint8Array(bytes)],{type:mime+'sheet'}))
 a.download=projects?'项目清单.xlsx':'项目导入模板.xlsx'
 a.click()
 setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}

function parts(raw:Uint8Array){
 const seen=new Set<string>()
 let expanded=0,compressed=0
 const files=unzipSync(raw,{filter(entry){
  const {name,size,originalSize}=entry
  if(seen.size>=48||seen.has(name)||!Number.isSafeInteger(originalSize)||originalSize<0||
    (expanded+=originalSize)>4*MB||(compressed+=size)>2*MB||
    (entry.compression===0&&size!==originalSize))reject()
  seen.add(name)
  if(!/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/\w+\.xml|xl\/(?:_rels\/workbook\.xml\.rels|workbook\.xml|styles\.xml|sharedStrings\.xml|theme\/theme\d+\.xml|worksheets\/sheet[12]\.xml))$/.test(name))
   reject('请使用模板，不要加入其他工作表、宏、链接、图片或附件。')
  return true
 }})
 const docs=new Map<string,Document>()
 const decoder=new TextDecoder('utf-8',{fatal:true})
 for(const [name,bytes] of Object.entries(files)){
  const xml=decoder.decode(bytes)
  if(/<!DOCTYPE|<!ENTITY/i.test(xml))reject()
  const doc=new DOMParser().parseFromString(xml,'application/xml')
  if(doc.querySelector('parsererror'))reject()
  if(doc.getElementsByTagNameNS('*','f').length||doc.getElementsByTagNameNS('*','definedName').length||
    doc.getElementsByTagNameNS('*','hyperlink').length||doc.querySelector('[TargetMode="External"]'))
   reject('工作簿含公式、命名区域或外部链接，请粘贴为纯文本后重试。')
  docs.set(name,doc)
 }
 return docs
}
const elements=(parent:Document|Element,name:string)=>Array.from(parent.getElementsByTagNameNS(main,name))
const rich=(parent:Element)=>elements(parent,'t').map(t=>t.textContent??'').join('')
function decode(raw:Uint8Array){
 const docs=parts(raw)
 const workbook=docs.get('xl/workbook.xml'),links=docs.get('xl/_rels/workbook.xml.rels'),sheet=docs.get('xl/worksheets/sheet1.xml')
 if(!docs.has('[Content_Types].xml')||!workbook||!links||!sheet)reject()
 const tabs=elements(workbook,'sheet')
 const id=tabs[0]?.getAttributeNS(rel,'id')
 const entry=Array.from(links.getElementsByTagNameNS(rels,'Relationship')).find(link=>link.getAttribute('Id')===id)
 if(!id||tabs[0].getAttribute('name')!=='项目'||tabs.length>2||(tabs[1]&&tabs[1].getAttribute('name')!=='分类')||
    !/^(?:\/xl\/)?worksheets\/sheet1\.xml$/.test(entry?.getAttribute('Target')??'')||elements(sheet,'mergeCell').length)
  reject('请保留模板的「项目」工作表及顺序，不要合并单元格。')
 const strings=docs.get('xl/sharedStrings.xml')
 const shared=strings?elements(strings,'si').map(rich):[]
 const rows:SheetRow[]=[]
 let previous=0,total=0
 for(const row of elements(sheet,'row')){
  const n=Number(row.getAttribute('r'))
  if(!Number.isInteger(n)||n<=previous||n>10001||(!previous&&n!==1))reject()
  previous=n
  const values:string[]=Array(headers.length).fill('')
  const seen=new Set<string>()
  for(const cell of elements(row,'c')){
   const ref=cell.getAttribute('r')??''
   const col=ref[0],type=cell.getAttribute('t')??'n'
   const index=col?.charCodeAt(0)-65
   const v=elements(cell,'v')[0]?.textContent??''
   if(type!=='inlineStr'&&!v)continue
   if(!/^[A-G]\d+$/.test(ref)||ref.slice(1)!==String(n)||seen.has(col))
    reject('第 '+n+' 行：请按模板只填写 A 至 G 列，导出清单不能直接覆盖已有项目。')
   seen.add(col)
   const value=type==='inlineStr'?rich(cell):type==='s'&&/^\d+$/.test(v)?shared[Number(v)]:type==='n'||type==='str'?v:undefined
   if(value===undefined||value.length>32767||(total+=value.length)>2*MB)reject('第 '+n+' 行：请检查单元格类型或数据量。')
   values[index]=value.replace(/_x([\da-f]{4})_/gi,(_,code)=>String.fromCharCode(parseInt(code,16)))
  }
  if(n===1){
   if(headers.some((header,i)=>values[i]!==header))reject('表头不匹配，请下载最新模板。')
  }else if(values.some(v=>v.trim())){
   if(['1','true'].includes(row.getAttribute('hidden')??''))reject('第 '+n+' 行已隐藏，请先取消隐藏或删除。')
   if(rows.length>=100)reject('每次最多导入 100 个项目，请分批处理。')
   if(!values[0].trim()||values[0].trim().length>240||!values[2].trim())reject('第 '+n+' 行：标题须为 1–240 个字，分类编号必填。')
   const [title,major,category,summary,stack,tags,features]=values
   rows.push({row:n,title,major,category,summary,stack,tags,features})
  }
 }
 if(!rows.length)reject('请在「项目」表填入至少一个项目。')
 return rows
}
export async function readProjects(file:File){
 if(!/\.xlsx$/i.test(file.name)||!file.size||file.size>2*MB)reject('请使用 2 MB 以内的 .xlsx 文件。')
 const raw=new Uint8Array(await file.arrayBuffer())
 try{return decode(raw)}
 catch(error){
  if(error instanceof WorkbookError)throw error
  reject()
 }
}
