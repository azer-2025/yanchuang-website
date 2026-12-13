import {test,after} from 'node:test'
import assert from 'node:assert/strict'
import {createElement} from 'react'
import {renderToStaticMarkup} from 'react-dom/server'
import {createServer} from 'vite'

const server=await createServer({configFile:false,server:{middlewareMode:true,watch:null,hmr:false},optimizeDeps:{noDiscovery:true},esbuild:{jsx:'automatic'}})
after(()=>server.close())
const {wechatId,copyWechat}=await server.ssrLoadModule('/src/prototype/WechatContact.tsx')
const {Contact}=await server.ssrLoadModule('/src/prototype/Public.tsx')
const {ShipcraftFooter}=await server.ssrLoadModule('/src/prototype/ShipcraftFooter.tsx')
globalThis.location=new URL('https://example.invalid/')
const id='test_fixture-01'
test('only show syntactically valid IDs',()=>{
 assert.equal(wechatId(' '+id+' '),id)
 for(const input of ['',undefined,'a1234','123456','foo bar','https://example.invalid','a'.repeat(21)]) assert.equal(wechatId(input),'')
})
test('success follows clipboard resolution; permission failure offers manual selection',async()=>{
 const writes=[]
 Object.defineProperty(navigator,'clipboard',{configurable:true,value:{writeText:async value=>writes.push(value)}})
 assert.match(await copyWechat(id),/已复制/)
 assert.deepEqual(writes,[id])
 navigator.clipboard.writeText=async()=>{throw new Error('denied')}
 assert.match(await copyWechat(id),/手动复制/)
 delete navigator.clipboard
 assert.match(await copyWechat(id),/手动复制/)
})
for(const component of [Contact,ShipcraftFooter]){
 test(component.name+' distinguishes unavailable, ID only and QR contact',()=>{
  const render=contact=>renderToStaticMarkup(createElement(component,{contact,db:{contact}}))
  const empty=render({wechat:'not valid'})
  assert.match(empty,/暂未开通微信咨询/)
  assert.doesNotMatch(empty,/not valid|复制微信号|扫码咨询|alt="微信咨询二维码"|data-analytics-consult/)
  const onlyId=render({wechat:id})
  assert.match(onlyId,/复制微信号/)
  assert.doesNotMatch(onlyId,/扫码咨询|alt="微信咨询二维码"|data-analytics-consult/)
  const qr=render({qr:{kind:'image',src:'/fixture.png'}})
  assert.match(qr,/alt="微信咨询二维码"/)
  if(component===ShipcraftFooter) assert.match(qr,/href="#footer-contact"/)
 })
}
