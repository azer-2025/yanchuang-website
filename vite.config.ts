import {defineConfig} from 'vite'
import {createRequire} from 'node:module'

export default defineConfig(({command})=>{
 if(command==='build')return {}
 const {loadConfig}=createRequire(import.meta.url)('./server/config.cjs')
 const {webPort,apiPort}=loadConfig('development')
 const local={host:'127.0.0.1',port:webPort,strictPort:true,proxy:{'/api':'http://127.0.0.1:'+apiPort}}
 return {server:{...local,watch:{ignored:['**/server/**']}},preview:local}
})
