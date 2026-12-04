<script setup lang="ts">
import {computed} from 'vue'
import {useRoute} from 'vue-router'
import SplitView from './ResumeSplitView.vue'
import {resumePreviewFiles} from '../../domain/resumePreview'
import ResumeFilePreview from './ResumeFilePreview.vue'
import ResumePageOrder from './ResumePageOrder.vue'
import ResumeSplitDialog from './ResumeSplitDialog.vue'
import type {Row} from '@skzz/libs-base'
const props=defineProps<{record?:Record<string,unknown>;menu?:string;task?:{kind:string;id:string};offerId?:string}>()
const emit=defineEmits<{pagesChanged:[];splitSaved:[]}>()
const route=useRoute(),activeMenu=computed(()=>props.menu||String(route.meta.menuId||'applicationList'))
const files=computed(()=>resumePreviewFiles(props.record))
const split=computed(()=>props.record?.resumeSplit as Row|undefined)
const order=computed(()=>props.record?.pageOrder as Row|undefined)
</script>
<template>
 <SplitView :key="JSON.stringify([files,task,activeMenu,offerId])" :has-file="!!files.length">
  <template #heading><slot name="heading"/></template>
  <template v-if="$slots.actions" #actions><slot name="actions"/></template>
  <template #preview>
   <div class="workspace-preview">
    <div v-if="(split||order)&&!task&&!offerId" class="workspace-preview-actions">
     <ResumeSplitDialog v-if="split" :split="split" @saved="emit('splitSaved')"/>
     <ResumePageOrder v-if="order" :order="order" @saved="emit('pagesChanged')"/>
    </div>
    <ResumeFilePreview :files="files" :menu="activeMenu" :task="task" :offer-id="offerId"/>
   </div>
  </template>
  <slot/>
 </SplitView>
</template>
<style scoped>
.workspace-preview{height:100%;min-height:0;display:flex;flex-direction:column}
.workspace-preview-actions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;padding:8px;flex-shrink:0;background:var(--el-bg-color);border-bottom:1px solid var(--el-border-color)}
.workspace-preview>:deep(.resume-file-preview){flex:1;min-height:0}
</style>
