<script setup lang="ts">
import {computed} from 'vue'
import {CopyDocument} from '@element-plus/icons-vue'
import {ElMessage} from 'element-plus'
const props=defineProps<{text?:string;meetingUrl?:string;taskUrl?:string;taskLabel?:string}>()
function safeUrl(value?:string){
  if(!value)return ''
  try{const url=new URL(value);return ['http:','https:'].includes(url.protocol)&&!url.username&&!url.password?value:''}catch{return ''}
}
function escaped(value:string){return value.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')}
const parts=computed<{text:string;url?:string}[]>(()=>{
  const links=[{url:safeUrl(props.meetingUrl),label:'进入会议',prefix:'(?:会议链接|进入会议)'},{url:safeUrl(props.taskUrl),label:props.taskLabel||'查看面试任务',prefix:'(?:登录查看面试任务|查看面试任务|查看面试安排)'}].filter(link=>link.url)
  let text=props.text||''
  for(const link of links)text=text.replace(new RegExp(`${link.prefix}[：:]\\s*${escaped(link.url)}`,'g'),()=>link.url)
  if(!links.length)return [{text}]
  return text.split(new RegExp(`(${links.map(link=>escaped(link.url)).join('|')})`,'g')).filter(Boolean).map(text=>{
    const link=links.find(link=>link.url===text)
    return link?{text:link.label,url:link.url}:{text}
  })
})
async function copy(url:string){
  try{await navigator.clipboard.writeText(url);ElMessage.success('链接已复制')}
  catch{ElMessage.error('复制失败，请允许浏览器访问剪贴板后重试')}
}
</script>
<template>
  <span class="meeting-text"><template v-for="(part,index) in parts" :key="index"><span v-if="part.url" class="meeting-link"><a :href="part.url" target="_blank" rel="noopener noreferrer">{{part.text}}</a><el-tooltip content="复制链接" placement="top" :show-after="300"><el-button link type="primary" :icon="CopyDocument" :aria-label="`复制${part.text}链接`" @click="copy(part.url)"/></el-tooltip></span><template v-else>{{part.text}}</template></template></span>
</template>
<style scoped>
.meeting-text{white-space:pre-wrap;overflow-wrap:anywhere}
.meeting-link{display:inline-flex;align-items:center;gap:6px;white-space:nowrap;vertical-align:baseline}
.meeting-link a{color:var(--el-color-primary);text-decoration:none}
.meeting-link a:hover{text-decoration:underline}
.meeting-link a:focus-visible{outline:2px solid var(--el-color-primary);outline-offset:3px}
.meeting-link :deep(.el-button){margin:0;padding:3px;min-height:24px;min-width:24px}
</style>
