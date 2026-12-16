import {experienceRoom} from './scripts/experience-room.mjs'
import {defineConfig} from 'vite'
import {createRequire} from 'node:module'
import {copyReleaseAssets} from './scripts/release-assets.mjs'

export default defineConfig(({command})=>{
 if(command==='build')return {
  envDir:false,
  build:{copyPublicDir:false},
  plugins:[{
   name:'copy-release-assets',
   writeBundle({dir}){
    if(!dir)throw new Error('Missing output directory')
    copyReleaseAssets(dir)
   }
  }]
 }
 const {loadConfig}=createRequire(import.meta.url)('./server/config.cjs')
 const {webPort,apiPort}=loadConfig('development')
 const local={host:'127.0.0.1',port:webPort,strictPort:true,proxy:{'/api':'http://127.0.0.1:'+apiPort}}
 return {plugins:[experienceRoom()],server:{...local,watch:{ignored:['**/server/**']}},preview:local}
})
