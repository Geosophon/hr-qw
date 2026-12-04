<script setup lang="ts">
import { computed } from 'vue'
import type { Row } from '@skzz/libs-base'
const stages:Record<string,string>={screening_pending:'待初筛',screening_manual:'待初筛复核',closed:'已拒绝/关闭'}
const props=defineProps<{events?:Row[];records?:Row[]}>()
const changes=computed(()=>(props.events||[]).filter(event=>event.eventType==='recommended_job_selected').slice().reverse().map(event=>{
  const payload=event.payload||{}
  const recommendation=(props.records||[]).find(record=>record.kind==='recommend'&&String(record.id)===String(payload.executionId))
  const selection=recommendation?.report?.selection||{}
  const data={...selection,...payload}
  const title=(prefix:'previousJob'|'job')=>{
    const id=data[`${prefix}Id`]
    const ranked=recommendation?.report?.rankings?.find((job:Row)=>String(job.jobId)===String(id))
    return data[`${prefix}Title`]||data[`${prefix}Snapshot`]?.title||ranked?.jobTitle||(id?`职位（ID：${id}）`:'历史职位未记录')
  }
  return {event,data,previousTitle:title('previousJob'),jobTitle:title('job')}
}))
function stamp(value:unknown){
  if(!value)return '时间未记录'
  const raw=String(value).replace(' ','T'),date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(raw)?raw:raw+'Z')
  return isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'medium'}).format(date)
}
</script>
<template>
  <section class="job-change-history" aria-label="职位变更记录">
    <h3>职位变更记录<span v-if="changes.length">（{{changes.length}}次）</span></h3>
    <el-empty v-if="!changes.length" description="暂无职位变更记录" :image-size="50"/>
    <article v-for="change in changes" :key="change.event.id" class="job-change">
      <header><strong>{{change.previousTitle}} → {{change.jobTitle}}</strong><el-tag size="small" :type="change.data.selectionMode==='auto'?'primary':'info'">{{change.data.selectionMode==='auto'?'自动选择':'人工选择'}}</el-tag></header>
      <p v-if="change.data.previousJobId&&String(change.data.previousJobId)===String(change.data.jobId)" class="note">重新选择当前职位并重新初筛</p>
      <p>{{stamp(change.data.selectedAt||change.event.foundTime)}} · {{change.data.selectionMode==='auto'?'发起人':'操作人'}}：{{change.data.selectedBy?.name||change.event.founderName||'未记录'}}</p>
      <p v-if="change.event.reason">{{change.event.reason}}</p>
      <dl>
        <template v-if="change.data.previousState"><dt>变更前进度</dt><dd>{{stages[change.data.previousState]||change.data.previousState}}<span v-if="change.data.previousRoundNo"> · 第{{change.data.previousRoundNo}}轮面试</span></dd></template>
        <dt>变更前职位</dt><dd>{{change.previousTitle}}<span v-if="change.data.previousJobId"> · ID：{{change.data.previousJobId}}</span><span v-if="change.data.previousJobVersionId"> · 发布版本：{{change.data.previousJobVersionId}}</span></dd>
        <dt>变更后职位</dt><dd>{{change.jobTitle}}<span v-if="change.data.jobId"> · ID：{{change.data.jobId}}</span><span v-if="change.data.jobVersionId"> · 发布版本：{{change.data.jobVersionId}}</span></dd>
        <template v-if="change.data.executionId"><dt>关联推荐</dt><dd>{{change.data.executionId}}</dd></template>
        <template v-if="change.data.screenExecutionId"><dt>重新初筛任务</dt><dd>{{change.data.screenExecutionId}}</dd></template>
      </dl>
      <details v-if="change.data.previousJobSnapshot||change.data.jobSnapshot">
        <summary>查看变更前后职位资料</summary>
        <section v-for="(snapshot,index) in [change.data.previousJobSnapshot,change.data.jobSnapshot]" :key="index">
          <template v-if="snapshot"><h4>{{index===0?'变更前':'变更后'}} · {{snapshot.title||'历史职位'}}</h4><p v-if="snapshot.location">工作地点：{{snapshot.location}}</p><p v-if="snapshot.responsibilities" class="snapshot-text">岗位职责：{{snapshot.responsibilities}}</p><p v-if="snapshot.requirements" class="snapshot-text">任职要求：{{snapshot.requirements}}</p></template>
        </section>
      </details>
    </article>
  </section>
</template>
<style scoped>
.job-change-history{margin:20px 0}.job-change-history h3{font-size:16px}.job-change{padding:16px 0;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.7;overflow-wrap:anywhere}.job-change header{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.job-change p{margin:8px 0;color:#475569}.job-change dl{display:grid;grid-template-columns:max-content minmax(0,1fr);gap:6px 16px;margin:12px 0 0}.snapshot-text{white-space:pre-wrap}.job-change summary{cursor:pointer;color:var(--el-color-primary)}.job-change dt,.note{color:#64748b}.job-change dd{margin:0}@media(max-width:600px){.job-change dl{grid-template-columns:1fr;gap:4px}.job-change dd{margin-bottom:8px}}
</style>
