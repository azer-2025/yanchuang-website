const test=require('node:test')
const assert=require('node:assert/strict')
const {initial,snapshot,check}=require('./dist/server/content.js')

test('production bootstrap keeps settings and taxonomy but does not seed demo projects or company claims',()=>{
 const demo=initial()
 const site=initial({production:true})
 check(site)
 assert.deepEqual(snapshot.parse(site),site)
 assert.deepEqual(site.cases,[])
 assert.deepEqual(site.contact,{wechat:'',note:''})
 assert.deepEqual(site.company,{...demo.company,intro:'',timeline:'',contact:''})
 assert.deepEqual(site.categories,demo.categories)
 assert.deepEqual(site.zones,demo.zones)
 assert.deepEqual(site.home,demo.home)
})

test('the development and launch-check reference remains independent of production bootstrap',()=>{
 const demo=initial()
 const site=initial({production:true})
 site.company.timeline='Edited timeline'
 assert.equal(demo.cases.length,10)
 assert.match(demo.company.intro,/需求验证阶段的公司介绍示例/)
 assert.ok(demo.company.timeline.trim())
 assert.deepEqual(initial().company,demo.company)
 assert.equal(initial({production:true}).company.timeline,'')
})
