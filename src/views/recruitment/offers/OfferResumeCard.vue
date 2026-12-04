<script setup lang="ts">
import {computed,ref} from 'vue'
import type {Row} from '@skzz/libs-base'
import ResumeWorkspace from '@/components/resume/ResumeWorkspace.vue'
import ResumeDataEditor from '@/components/resume/ResumeDataEditor.vue'
import {resumeFields} from '../../../domain/resumeData'
const props=defineProps<{offerId:string;snapshot?:Row}>()
const open=ref(false)
const fields=computed(()=>resumeFields(props.snapshot?.resumeData||{}))
const facts=computed(()=>({姓名:fields.value.name||props.snapshot?.profile?.name,联系电话:fields.value.phone||props.snapshot?.profile?.phone,学历:fields.value.education||props.snapshot?.profile?.education,学校:fields.value.school||props.snapshot?.profile?.school,专业:fields.value.major||props.snapshot?.profile?.major,工作经验:fields.value.experience||props.snapshot?.profile?.experience}))
</script>
<template>
 <section class="hr-detail-section offer-resume"><div class="card-heading"><h3>简历</h3><el-button v-if="snapshot" type="primary" plain @click="open=true">查看简历与原件</el-button></div>
  <template v-if="snapshot"><p class="resume-note">本次投递确认的简历</p><dl class="resume-facts"><div v-for="(value,label) in facts" :key="label"><dt>{{label}}</dt><dd>{{value||'未提供'}}</dd></div></dl><p class="resume-file">原文件：{{snapshot.fileName||'未记录原文件名称'}}</p></template><el-alert v-else title="简历资料尚未加载，请刷新详情；仍无法读取时请联系管理员检查服务版本。" type="info" :closable="false"/>
  <el-dialog v-model="open" title="简历" fullscreen append-to-body destroy-on-close class="hr-content-dialog resume-workspace-dialog"><ResumeWorkspace v-if="open&&snapshot" :record="{snapshot}" menu="offerList" :offer-id="offerId"><h3>已确认简历资料</h3><ResumeDataEditor v-if="snapshot.resumeData" :model-value="snapshot.resumeData" disabled/><template v-else><dl class="resume-facts"><div v-for="(value,label) in facts" :key="label"><dt>{{label}}</dt><dd>{{value||'未提供'}}</dd></div></dl><p class="resume-text">{{snapshot.resumeText||'暂无结构化资料，请对照简历原文件。'}}</p></template></ResumeWorkspace></el-dialog>
 </section>
</template>
<style scoped>
.card-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.card-heading h3{margin:0}.resume-note,.resume-file{font-size:13px;color:#8993a3;line-height:1.7;overflow-wrap:anywhere}.resume-facts{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:18px 24px;margin:20px 0}.resume-facts dt{color:#8993a3;font-size:12px;margin-bottom:7px}.resume-facts dd{margin:0;color:#34445c;font-size:14px;overflow-wrap:anywhere;white-space:pre-wrap}.resume-text{white-space:pre-wrap;overflow-wrap:anywhere;line-height:1.8}@media(max-width:720px){.resume-facts{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}}
</style>
