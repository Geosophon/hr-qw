<script setup lang="ts">
import {ref,onMounted,onBeforeUnmount} from 'vue'
import type {PDFDocumentLoadingTask,PDFDocumentProxy,RenderTask} from 'pdfjs-dist'
// Install before the dynamic PDF.js import; the worker installs its own copy.
import '../../domain/pdfPromiseCompatibility.js'
import {pdfDocumentOptions} from '../../domain/pdfDocumentOptions.js'
import workerUrl from '../../domain/pdf.worker.js?worker&url'
const props=withDefaults(defineProps<{url:string;label?:string;zoomable?:boolean}>(),{label:'Offer PDF',zoomable:false})
const canvas=ref<HTMLCanvasElement>(),host=ref<HTMLElement>(),page=ref(1),pages=ref(0),busy=ref(true),error=ref(''),zoom=ref(1)
let loading:PDFDocumentLoadingTask|undefined,document:PDFDocumentProxy|undefined,rendering:RenderTask|undefined,alive=true,observer:ResizeObserver|undefined,frame=0,renderSequence=0,lastWidth=0
async function render(){
 if(!document||!canvas.value||!alive||!host.value?.clientWidth)return
 const run=++renderSequence,previous=rendering;previous?.cancel()
 busy.value=true;error.value=''
 try{
  await previous?.promise.catch(()=>undefined)
  if(!alive||run!==renderSequence)return
  const pdfPage=await document.getPage(page.value);if(!alive||run!==renderSequence)return
  const original=pdfPage.getViewport({scale:1}),width=Math.min(900,Math.max(240,(host.value?.clientWidth||900)-32))*zoom.value,scale=width/original.width,ratio=Math.min(window.devicePixelRatio||1,2)
  const viewport=pdfPage.getViewport({scale:scale*ratio}),target=canvas.value
  target.width=Math.ceil(viewport.width);target.height=Math.ceil(viewport.height);target.style.width=`${width}px`;target.style.height='auto'
  rendering=pdfPage.render({canvas:target,viewport});await rendering.promise
 }catch(e){if(alive&&run===renderSequence)error.value=e instanceof Error?e.message:'PDF预览加载失败，请下载查看'}finally{if(alive&&run===renderSequence)busy.value=false}
}
async function move(delta:number){if(busy.value)return;page.value+=delta;await render()}
async function resize(value:number){if(busy.value)return;zoom.value=Math.max(.5,Math.min(3,value));await render()}
onMounted(async()=>{observer=new ResizeObserver(()=>{const width=host.value?.clientWidth||0;if(width>0&&width!==lastWidth){lastWidth=width;cancelAnimationFrame(frame);frame=requestAnimationFrame(()=>{void render()})}});if(host.value)observer.observe(host.value);try{const pdfjs=await import('pdfjs-dist/legacy/build/pdf.mjs');if(!alive)return;pdfjs.GlobalWorkerOptions.workerSrc=workerUrl;loading=pdfjs.getDocument({...pdfDocumentOptions(),url:props.url,enableXfa:false,maxImageSize:20000000});document=await loading.promise;if(!alive){await loading.destroy();return}pages.value=document.numPages;await render()}catch(e){if(alive){error.value=e instanceof Error?e.message:'PDF预览加载失败，请下载查看';busy.value=false}}})
onBeforeUnmount(()=>{alive=false;renderSequence++;observer?.disconnect();cancelAnimationFrame(frame);rendering?.cancel();void loading?.destroy()})
</script>
<template><div ref="host" class="offer-pdf-preview" :class="{'is-zoomable':zoomable}"><div class="pdf-page-controls"><el-button :disabled="busy||page<=1" @click="move(-1)">上一页</el-button><span role="status">{{pages?`第 ${page} / ${pages} 页`:'正在读取PDF…'}}</span><el-button :disabled="busy||page>=pages" @click="move(1)">下一页</el-button><template v-if="zoomable"><el-button :disabled="busy||zoom<=.5" aria-label="缩小原简历" @click="resize(zoom-.25)">缩小</el-button><span>{{Math.round(zoom*100)}}%</span><el-button :disabled="busy||zoom>=3" aria-label="放大原简历" @click="resize(zoom+.25)">放大</el-button><el-button :disabled="busy" @click="resize(1)">适合宽度</el-button></template><span v-if="busy&&pages">正在渲染…</span></div><el-alert v-if="error" :title="error" type="error" :closable="false"/><div class="pdf-sheet"><canvas ref="canvas" role="img" :aria-label="`${label} 第${page}页`"/></div></div></template>
<style scoped>.offer-pdf-preview{min-height:100%;background:#e8edf3}.pdf-page-controls{position:sticky;top:0;z-index:1;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:12px;padding:10px 16px;border-bottom:1px solid #cbd5e1;background:#f8fafc;color:#334155}.pdf-page-controls .el-button{margin-left:0}.pdf-sheet{box-sizing:border-box;display:flex;justify-content:center;padding:16px}.pdf-sheet canvas{max-width:100%;height:auto;box-shadow:0 2px 12px #33415524;background:white}.is-zoomable .pdf-sheet{width:max-content;min-width:100%}.is-zoomable .pdf-sheet canvas{max-width:none}</style>
