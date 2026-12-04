<script setup lang="ts">
import {ref} from 'vue'
withDefaults(defineProps<{hasFile?:boolean;label?:string}>(),{hasFile:true,label:'对应内容'})
const previewOpen=ref(true)
</script>
<template>
 <section v-if="!hasFile" class="resume-split-fallback" :aria-label="label"><div v-if="$slots.heading||$slots.actions" class="resume-split-toolbar"><slot name="heading"/><div v-if="$slots.actions" class="resume-split-actions"><slot name="actions"/></div></div><slot/></section>
 <section v-else class="resume-split-view">
  <div class="resume-split-columns" :class="{'has-preview':hasFile&&previewOpen}">
   <aside v-if="hasFile" v-show="previewOpen" class="resume-split-original" aria-label="原简历预览"><slot name="preview"/></aside>
   <div class="resume-split-main">
    <div class="resume-split-toolbar"><slot name="heading"/><div class="resume-split-actions"><slot name="actions"/><el-button plain type="primary" :aria-expanded="previewOpen" @click="previewOpen=!previewOpen">{{previewOpen?'收起原文件预览':'查看简历原文件'}}</el-button></div></div>
    <section class="resume-split-content" :aria-label="label"><slot/></section>
   </div>
  </div>
  <footer v-if="$slots.footer" class="resume-split-footer"><slot name="footer"/></footer>
 </section>
</template>
<style scoped>
.resume-split-fallback{flex:1;min-width:0;min-height:0;overflow:auto;overscroll-behavior:contain}
.resume-split-actions{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;min-width:0;margin-left:auto}
.resume-split-footer{flex-shrink:0;padding-top:12px;border-top:1px solid var(--el-border-color)}.resume-split-view{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0;height:100%;gap:12px}.resume-split-toolbar{display:flex;align-items:center;justify-content:flex-end;flex-wrap:wrap;gap:8px;flex-shrink:0}.resume-split-toolbar:empty{display:none}.resume-split-toolbar :deep(.el-button){margin-left:0}.resume-split-toolbar :deep(h3){margin:0!important;overflow-wrap:anywhere}.resume-split-columns{display:grid;grid-template-columns:minmax(0,1fr);gap:20px;flex:1;min-height:0}.resume-split-columns.has-preview{grid-template-columns:minmax(0,1fr) minmax(360px,1fr)}.resume-split-original,.resume-split-main,.resume-split-content{min-width:0;min-height:0}.resume-split-main{display:flex;flex-direction:column;gap:8px}.resume-split-content{flex:1;overflow:auto;overscroll-behavior:contain;padding-right:8px;overflow-wrap:anywhere}.resume-split-fallback>.resume-split-toolbar{margin-bottom:8px}
@media(max-width:1000px){.resume-split-columns.has-preview{display:flex;flex-direction:column;gap:12px;overflow:auto}.resume-split-original{height:55dvh;min-height:300px;flex-shrink:0}.has-preview .resume-split-main{display:contents}.has-preview .resume-split-toolbar{order:-1}.has-preview .resume-split-content{flex:none;overflow:visible;padding-right:0}}
</style>
<style>
.el-dialog.resume-workspace-dialog.is-fullscreen{display:flex;flex-direction:column;overflow:hidden;height:100dvh}.el-dialog.resume-workspace-dialog.is-fullscreen>.el-dialog__body{display:flex;flex:1;flex-direction:column;min-height:0;max-height:none;overflow:hidden}.el-dialog.resume-workspace-dialog>.el-dialog__header,.el-dialog.resume-workspace-dialog>.el-dialog__footer{flex-shrink:0}
</style>
