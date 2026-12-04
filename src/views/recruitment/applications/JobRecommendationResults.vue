<script setup lang="ts">
import { computed } from 'vue'
import type { Row } from '@skzz/libs-base'
const props=defineProps<{records?:Row[];revision?:string|number;selectable?:boolean;busy?:boolean}>()
const emit=defineEmits<{select:[record:Row,job:Row]}>()
function canSelect(record:Row){return props.selectable&&record.state==='succeeded'&&String(record.sourceRevision)===String(props.revision)&&record.report?.selection?.state!=='applied'}
const recommendations=computed(()=>(props.records||[]).filter(row=>row.kind==='recommend'))
const labels:Record<string,string>={pending:'等待推荐',running:'正在比较职位',retry_wait:'等待重试',succeeded:'推荐已完成',blocked:'待配置',failed:'推荐未完成',unknown:'结果待核查',cancelled:'任务已取消'}
</script>
<template>
  <section class="recommendation-results" aria-label="职位推荐结果">
    <el-empty v-if="!recommendations.length" description="暂无职位推荐结果" :image-size="50"/>
    <article v-for="(record,index) in recommendations" :key="record.id" class="recommendation-run">
      <header><strong>{{index===0?'最近一次职位推荐':'历史职位推荐'}} · {{labels[record.state]||record.state}}</strong><el-tag v-if="revision!=null&&String(record.sourceRevision)!==String(revision)" type="info" size="small">投递已更新，仅供历史参考</el-tag></header>
      <p class="selection-status" v-if="record.report?.selection?.state==='applied'">{{record.report.selection.mode==='auto'?'已自动选择':'已人工选择'}}：{{record.report.selection.jobTitle||'推荐岗位'}}，已替换当前岗位并提交重新初筛。</p>
      <p v-else-if="record.report?.selection?.state==='manual_required'" role="status">{{record.report.selection.message}}</p>
      <p v-else-if="record.state==='succeeded'&&canSelect(record)">请选择一个岗位，替换当前岗位并重新初筛。</p>
      <p v-else-if="['pending','running','retry_wait','unknown'].includes(record.state)">{{record.selectionMode==='auto'?'自动选择最合适岗位：完成后自动替换当前岗位并重新初筛。':'人工判定：推荐完成后需选择岗位。'}}</p>
      <p v-if="record.errorMessage" role="status">{{record.errorMessage}}</p>
      <p v-else-if="['pending','running','retry_wait'].includes(record.state)" role="status">正在对照简历与所选职位，结果会自动刷新。</p>
      <p v-else-if="record.state==='unknown'">请先在智能体调用记录中核查本次执行结果。</p>
      <ol v-if="record.state==='succeeded'&&record.report?.rankings?.length" class="rankings">
        <li v-for="(job,rank) in record.report.rankings" :key="job.jobId">
          <div class="rank-heading"><strong>{{Number(rank)+1}}. {{job.jobTitle||'职位'}}</strong><el-tag :type="job.score==null?'info':'primary'">{{job.score==null?'信息不足，未评分':`匹配度 ${job.score} / 100`}}</el-tag></div>
          <el-button v-if="canSelect(record)" type="primary" plain :disabled="busy" @click="emit('select',record,job)">选择此岗位并重新初筛</el-button>
          <p>{{job.summary}}</p>
          <div v-for="field in ([['strengths','匹配点'],['gaps','差距'],['missing','待核实']] as const)" :key="field[0]" class="rank-facts"><template v-if="job[field[0]]?.length"><strong>{{field[1]}}</strong><ul><li v-for="(text,i) in job[field[0]]" :key="i">{{text}}</li></ul></template></div>
        </li>
      </ol>
    </article>
  </section>
</template>
<style scoped>
.recommendation-run{padding:16px 0;border-bottom:1px solid #e2e8f0;font-size:14px;line-height:1.7}.recommendation-run>header,.rank-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.rankings{list-style:none;padding:0;margin:16px 0}.rankings>li{padding:16px;margin:12px 0;background:#f8fafc;border:1px solid #e2e8f0;border-radius:8px}.rankings p,.rank-facts{overflow-wrap:anywhere;white-space:pre-wrap}.rank-facts{font-size:13px;color:#475569}.rank-facts ul{margin:4px 0 12px;padding-left:20px}.rank-facts strong{color:#334155}
</style>
