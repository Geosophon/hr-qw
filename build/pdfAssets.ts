import {readFileSync, readdirSync} from 'node:fs'
import {createRequire} from 'node:module'
import {dirname, join} from 'node:path'
import type {Plugin} from 'vite'

// Keep PDF.js character maps, fallback fonts and image decoders on this origin.
export function pdfAssets(): Plugin {
  const require=createRequire(import.meta.url)
  const root=dirname(require.resolve('pdfjs-dist/package.json'))
  const {version}=JSON.parse(readFileSync(join(root,'package.json'),'utf8'))
  const files=new Map<string,Buffer>()
  for(const folder of ['cmaps','standard_fonts','wasm']){
    for(const filename of readdirSync(join(root,folder))){
      files.set(`pdfjs/${version}/${folder}/${filename}`,readFileSync(join(root,folder,filename)))
    }
  }
  let base='/'
  return {
    name:'hr-pdf-assets',
    configResolved(config){base=config.base},
    generateBundle(){
      for(const [fileName,source] of files)this.emitFile({type:'asset',fileName,source})
    },
    configureServer(server){
      server.middlewares.use((req,res,next)=>{
        const pathname=new URL(req.url||'/', 'http://localhost').pathname
        const file=pathname.startsWith(base)?pathname.slice(base.length):''
        const body=files.get(file)
        if(!body)return next()
        res.setHeader('Content-Type',file.endsWith('.wasm')?'application/wasm':file.endsWith('.js')?'text/javascript':'application/octet-stream')
        res.end(body)
      })
    },
  }
}
