import {defineConfig} from 'vite'
const local={host:'127.0.0.1',port:5173,strictPort:true,proxy:{'/api':'http://127.0.0.1:3519'}}
export default defineConfig({server:{...local,watch:{ignored:['**/server/**']}},preview:local})
