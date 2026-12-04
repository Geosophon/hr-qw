import {test} from 'node:test'
import assert from 'node:assert/strict'
import {fileURLToPath} from 'node:url'
import {build} from 'vite'

const repository=fileURLToPath(new URL('../../',import.meta.url))
for(const [app,viewer] of [
 ['hr-qw','src/components/offer/OfferPdfPreview.vue'],
 ['hr-h5','src/components/resume/PdfPreview.vue'],
 ['hr-mobile','src/native/features/Pdf.vue'],
]){
 test(`${app} emits a JavaScript PDF worker under its deployment prefix`,async()=>{
  const result=await build({
   root:`${repository}${app}`,
   configFile:`${repository}${app}/vite.config.ts`,
   base:`/hr/${app}/`,
   logLevel:'error',
   build:{write:false,minify:false,rollupOptions:{input:`${repository}${app}/${viewer}`,preserveEntrySignatures:'strict'}},
  })
  const output=(Array.isArray(result)?result:[result]).flatMap(bundle=>bundle.output)
  for(const file of ['cmaps/UniGB-UCS2-H.bcmap','cmaps/Adobe-GB1-UCS2.bcmap','standard_fonts/FoxitSerif.pfb','wasm/openjpeg.wasm']){
   assert.ok(output.some(asset=>asset.type==='asset'&&asset.fileName.endsWith('/'+file)),
    `PDF rendering resource must be deployed: ${file}`)
  }
  const worker=output.find(file=>/pdf\.worker-/.test(file.fileName))
  assert.ok(worker,'the PDF worker must be included in the build')
  assert.match(worker.fileName,/\.js$/,'worker must use .js for deployed JavaScript MIME mappings')
  assert.ok(output.some(file=>file.type==='chunk'&&file.code.includes(`/hr/${app}/${worker.fileName}`)),
   'the viewer must reference the emitted worker with the application deployment prefix')
 })
}
