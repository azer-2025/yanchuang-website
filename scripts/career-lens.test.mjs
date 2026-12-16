// node --experimental-strip-types --test scripts/career-lens.test.mjs
import test from 'node:test'
import assert from 'node:assert/strict'
import {sample,metrics,group,forecast,importCSV,columns,keys,validate} from '../src/experiences/career-lens/model.ts'
const rows=sample()
test('annual sample reconciles with all twelve monthly slices',()=>{
 assert.equal(group(rows,'city').length,12)
 const months=group(rows,'month')
 assert.equal(months.length,12)
 assert.equal(months.reduce((n,m)=>n+m.count,0),metrics(rows)[0])
 assert.ok(rows.every(j=>!validate(j)))
})
test('pay weighted by intake and firms counted once',()=>{
 assert.deepEqual(metrics([{...rows[0],pay:10000,count:1},{...rows[0],pay:20000,count:3}]),[4,17500,1,2])
 assert.deepEqual(metrics([]),[0,0,0,0])
})
test('linear projection of three periods clips negatives',()=>{
 assert.deepEqual(forecast([2,5,8,11]),[14,17,20])
 assert.deepEqual(forecast([4,3,2,1]),[0,0,0])
 assert.deepEqual(forecast([1]),[])
})
test('CSV trims, deduplicates, validates and supports quoted cells',()=>{
 const head=Object.values(columns).join(',')
 const row=keys.map(k=>k==='company'?'"测试,科技"':rows[0][k]).join(',')
 const imported=importCSV([head,row,row].join('\n'),[])
 assert.equal(imported.added[0].company,'测试,科技')
 assert.equal(imported.skipped,1)
 assert.equal(importCSV([head,row].join('\n'),imported.added).added.length,0)
 assert.throws(()=>importCSV([head,row,row.replace('测试','=测试')].join('\n'),[]))
 assert.throws(()=>importCSV('无效表头\n'+row,[]))
})

