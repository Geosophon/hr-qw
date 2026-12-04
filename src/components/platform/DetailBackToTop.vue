<script setup lang="ts">
import {onBeforeUnmount,onMounted,ref} from 'vue'
import {Top} from '@element-plus/icons-vue'

const visible=ref(false),position=ref({right:'24px',bottom:'24px',zIndex:2001})
const host=ref<HTMLElement>()
const remembered=new WeakMap<HTMLElement,HTMLElement>()
const scrollAreas='.el-dialog__body,.el-drawer__body,.resume-split-content,.resume-split-columns,.resume-split-fallback,.company-versions,.job-version-list'
let active:HTMLElement|undefined,frame=0,observer:MutationObserver|undefined

function topDialog() {
  return Array.from(document.querySelectorAll<HTMLElement>('.el-dialog,.el-drawer'))
    .filter(dialog=>dialog.getBoundingClientRect().height>0&&getComputedStyle(dialog).visibility!=='hidden')
    .map((dialog,index)=>({dialog,index,z:Number(getComputedStyle(dialog.closest('.el-overlay')||dialog).zIndex)||0}))
    .sort((a,b)=>b.z-a.z||b.index-a.index)[0]
}
function refresh() {
  frame=0
  const top=topDialog()
  if(!top){visible.value=false;host.value=undefined;active=undefined;return}
  host.value=top.dialog
  const rememberedTarget=remembered.get(top.dialog)
  const targets=Array.from(top.dialog.querySelectorAll<HTMLElement>(scrollAreas))
  const scrollable=(target:HTMLElement)=>/(auto|scroll)/.test(getComputedStyle(target).overflowY)&&target.scrollHeight>target.clientHeight
  active=rememberedTarget?.isConnected&&top.dialog.contains(rememberedTarget)&&scrollable(rememberedTarget)?rememberedTarget:targets.find(target=>scrollable(target)&&target.scrollTop>240)
  visible.value=!!active&&active.scrollTop>240
  if(!visible.value)return
  const rect=top.dialog.getBoundingClientRect(),footer=top.dialog.querySelector<HTMLElement>(':scope > .el-dialog__footer,:scope > .el-drawer__footer')
  const next={right:`${Math.max(20,window.innerWidth-rect.right+20)}px`,bottom:`${Math.max(20,window.innerHeight-rect.bottom+20)+(footer?.offsetHeight||0)}px`,zIndex:top.z+1}
  if(next.right!==position.value.right||next.bottom!==position.value.bottom||next.zIndex!==position.value.zIndex)position.value=next
}
function schedule() {if(!frame)frame=requestAnimationFrame(refresh)}
function scrolled(event:Event) {
  const target=event.target
  if(!(target instanceof HTMLElement)||!target.matches(scrollAreas)||target.closest('.resume-split-original'))return
  const dialog=target.closest<HTMLElement>('.el-dialog,.el-drawer')
  if(!dialog||!/(auto|scroll)/.test(getComputedStyle(target).overflowY))return
  remembered.set(dialog,target)
  schedule()
}
function backToTop() {
  active?.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})
}
onMounted(()=>{
  document.addEventListener('scroll',scrolled,true)
  window.addEventListener('resize',schedule)
  // Dialogs are teleported and can be stacked; hide the lower dialog's button while another is open.
  observer=new MutationObserver(schedule)
  observer.observe(document.body,{childList:true,subtree:true,attributes:true,attributeFilter:['style','class']})
  schedule()
})
onBeforeUnmount(()=>{
  document.removeEventListener('scroll',scrolled,true)
  window.removeEventListener('resize',schedule)
  observer?.disconnect()
  cancelAnimationFrame(frame)
})
</script>
<template>
 <Teleport v-if="visible&&host" :to="host"><button class="detail-back-to-top" :style="position" type="button" aria-label="回到顶部" title="回到顶部" @click="backToTop"><Top aria-hidden="true"/></button></Teleport>
</template>
<style scoped>
.detail-back-to-top{position:fixed;display:grid;place-items:center;width:44px;height:44px;padding:11px;color:var(--el-color-primary);background:var(--el-bg-color,#fff);border:1px solid var(--el-border-color);border-radius:50%;box-shadow:0 3px 12px #0002;cursor:pointer}.detail-back-to-top:hover{background:var(--el-color-primary-light-9)}.detail-back-to-top:focus-visible{outline:2px solid var(--el-color-primary);outline-offset:3px}.detail-back-to-top svg{width:22px;height:22px}
</style>
