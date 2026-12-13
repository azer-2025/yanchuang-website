import {defineConfig} from 'vite'
import {createRequire} from 'node:module'
import {cpSync} from 'node:fs'
import {resolve} from 'node:path'

// Preserve source plates and retired cuts locally without shipping them in dist.
const oceanSources=new Set([
 'douyin-ocean-plate.mp4', 'douyin-ocean-plate-clarity.mp4', 'douyin-reference.mp4',
 'reference-surface-clarity.mp4', 'reference-underwater-clarity.mp4', 'wave-dive.mp4',
].map(name=>resolve('public/media/ocean',name)))

export default defineConfig(({command})=>{
 if(command==='build')return {
  build:{copyPublicDir:false},
  plugins:[{
   name:'copy-public-without-ocean-sources',
   writeBundle({dir}){
    if(!dir)throw new Error('Missing output directory')
    cpSync(resolve('public'),dir,{recursive:true,filter:src=>!oceanSources.has(src)})
   }
  }]
 }
 const {loadConfig}=createRequire(import.meta.url)('./server/config.cjs')
 const {webPort,apiPort}=loadConfig('development')
 const local={host:'127.0.0.1',port:webPort,strictPort:true,proxy:{'/api':'http://127.0.0.1:'+apiPort}}
 return {server:{...local,watch:{ignored:['**/server/**']}},preview:local}
})
