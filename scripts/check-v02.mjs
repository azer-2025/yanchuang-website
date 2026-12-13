import assert from 'node:assert/strict';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import ts from 'typescript';
const dir=await fs.mkdtemp(path.join(os.tmpdir(),'yanchuang-v02-'));
for(const name of ['business','model','demoSeed']){const source=(await fs.readFile('src/prototype/'+name+'.ts','utf8')).replace(/from '(\.\/[^']+)'/g,"from '$1.mjs'");await fs.writeFile(path.join(dir,name+'.mjs'),ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022}}).outputText);}
try{
 const {seed}=await import(pathToFileURL(path.join(dir,'demoSeed.mjs')));
 const {normalizeBusiness}=await import(pathToFileURL(path.join(dir,'model.mjs')));
 const {businessZones}=await import(pathToFileURL(path.join(dir,'business.mjs')));
 const db=seed();assert.equal(db.zones.length,4);assert.equal(db.cases.length,10);
 assert.deepEqual(businessZones[0].keywords,['STM32','单片机','PCB设计','传感器','MATLAB仿真']);
 assert.deepEqual(businessZones[1].keywords,['Java','Python','Spring Boot','Qt','MySQL','算法']);
 assert.ok(businessZones[1].intro.includes('人工智能应用'));
 for(const zone of businessZones)assert.ok(db.cases.some(c=>c.zone===zone.id));
 const old=structuredClone(db);delete old.partitionsV2;delete old.zones;
 old.cases=old.cases.filter(c=>!c.id.startsWith('demo-')).map(c=>{delete c.zone;return c});
 old.categories=old.categories.filter(c=>['system','data','ai','miniapp','engineering','business'].includes(c.id)).map(c=>({...c,zone:['engineering','business'].includes(c.id)?'other':'computer'}));
 old.categories.push({id:'custom',name:'待确认的跨专业项目',zone:'other'});
 old.cases.push({...structuredClone(old.cases[0]),id:'custom-case',title:'用户已有未归类项目',category:'custom',status:'draft'});
 old.home.subtitle='用户已经编辑的首页内容';
 const before=JSON.stringify(old);const updated=normalizeBusiness(old);
 assert.equal(JSON.stringify(old),before,'Adapter must not mutate existing data');
 assert.deepEqual(updated.cases.map(c=>c.id),old.cases.map(c=>c.id),'Never add or reorder projects on import');
 assert.deepEqual(updated.categories.map(c=>c.id),old.categories.map(c=>c.id),'Never insert demo categories on import');
 const empty=normalizeBusiness({...old,cases:[],categories:[]});
 assert.deepEqual(empty.cases,[],'Empty snapshot must not create any published fixtures');
 assert.deepEqual(empty.categories,[]);
 const own=normalizeBusiness({...old,cases:[{...old.cases.at(-1),id:'machine'},{...old.cases.at(-1),id:'demo-stm32',category:'engineering'}]});
 assert.deepEqual(own.cases.map(c=>[c.id,c.zone,c.status]),[['machine','pending','draft'],['demo-stm32','mechanical','draft']],
   'Use actual categories, never treat the IDs of existing projects as owned by demo fixtures');
 for(const c of old.cases){const next=updated.cases.find(x=>x.id===c.id);const {zone,...rest}=next;assert.deepEqual(rest,c,'Case content must be preserved');}
 assert.equal(updated.cases.find(c=>c.id==='custom-case').zone,'pending');
 assert.equal(updated.home.subtitle,old.home.subtitle);
 assert.equal(updated.cases.find(c=>c.id==='finance').zone,'management');
 assert.deepEqual(normalizeBusiness(updated),updated,'Repeated normalization must preserve the migrated snapshot');
 console.log('PASS: official keywords, four-zone demo coverage, no invented records on legacy import, existing case content/drafts/media/order retention, pending classification, idempotence.');
}finally{await fs.unlink(path.join(dir,'business.mjs'));await fs.unlink(path.join(dir,'model.mjs'));await fs.unlink(path.join(dir,'demoSeed.mjs'));await fs.rmdir(dir);}
