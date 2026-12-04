<script setup lang="ts">
import {reactive} from 'vue'
import {dataset,useDataService} from '@skzz/libs-base'
import {ElMessageBox} from 'element-plus'
import AgentCallsPanel from '@/components/ai/AgentCallsPanel.vue'
import InterviewQuestionEditor from './InterviewQuestionEditor.vue'
import {useInterviewQuestions,difficultyLabels,dimensionLabels,questionMinutes} from '@/domain/interviewQuestions'
const props=defineProps<{task:{kind:string;id:string}}>(),emit=defineEmits<{close:[]}>(),service=useDataService('interviewTaskList')
const vm=reactive(useInterviewQuestions(async(action,extra={})=>{const key='interviewQuestion.'+action;const res=await service.button('questions').exec({[key]:{...props.task,...extra}});const data:any=dataset(res,key);return data?.data??data}))
async function close(done?:()=>void){if(vm.busy)return;if(vm.dirty){try{await ElMessageBox.confirm('有未保存的题目调整，离开将丢失这些调整。可返回并点击“保存草稿”。','离开备题',{confirmButtonText:'离开',cancelButtonText:'返回编辑'})}catch{return}}if(done)done();emit('close')}
</script>
<template>
  <el-dialog :model-value="true" title="面试题目" class="hr-content-dialog interview-questions-dialog" fullscreen append-to-body :close-on-click-modal="false" :close-on-press-escape="!vm.busy" :show-close="!vm.busy" :before-close="close">
    <div class="questions-workspace" v-loading="vm.busy">
      <el-alert v-if="vm.error" :title="vm.error" type="error" :closable="false" show-icon/>
      <el-alert v-if="vm.notice" :title="vm.notice" type="success" :closable="false" show-icon/>
      <section v-if="vm.work" class="hr-detail-section">
        <h3>本次面试</h3>
        <dl class="recruitment-summary question-summary">
          <div><dt>应聘者</dt><dd>{{vm.work.profile?.name||'未提供姓名'}}</dd></div>
          <div><dt>面试职位</dt><dd>{{vm.work.job?.title||'未记录'}}</dd></div>
          <div><dt>面试安排</dt><dd>第{{vm.work.roundNo}}轮 · {{vm.work.durationMinutes}}分钟</dd></div>
        </dl>
      </section>
      <el-button v-if="!vm.work" @click="vm.load">重新加载</el-button>
      <section v-if="vm.work?.questions?.length" class="hr-detail-section">
        <h3>当前面试题目 <span class="question-count">{{vm.work.questions.length}}题</span></h3>
        <details v-for="(q,index) in vm.work.questions" :key="q.id" class="question-history">
          <summary>{{Number(index)+1}}. {{q.text}}</summary>
          <p class="question-note">所属职位：{{q.job?.title}} · {{difficultyLabels[q.difficulty]}} · 建议{{questionMinutes(q.seconds)}}分钟</p>
          <p class="question-answer">{{q.reference}}</p>
        </details>
      </section>
      <section v-if="vm.work?.editable" class="hr-settings-section">
        <h3>出题设置</h3>
        <el-form label-position="top" :disabled="!vm.editable" @submit.prevent="vm.generate">
          <div class="question-config-grid">
            <el-form-item label="每批题数"><el-input-number v-model="vm.config.count" :min="1" :max="30" controls-position="right" @change="vm.edit"/></el-form-item>
            <el-form-item label="题目难度"><el-select v-model="vm.config.difficulty" placeholder="请选择难度" @change="vm.edit"><el-option v-for="(label,key) in difficultyLabels" :key="key" :label="label" :value="key"/></el-select></el-form-item>
          </div>
          <el-form-item label="面试官要求"><el-input v-model="vm.config.requirements" type="textarea" :autosize="{minRows:3,maxRows:6}" maxlength="10000" placeholder="填写重点考察能力、需要核实的项目经历、题型偏好等" @input="vm.edit"/></el-form-item>
        </el-form>
        <p class="question-note">结合本次完整简历、投递职位、轮次和实际面试时长出题，换一批会保留题目篮。</p>
        <div class="task-actions"><el-button type="primary" :loading="vm.active||vm.busy" :disabled="!vm.editable" @click="vm.generate">{{vm.callId?'换一批':'开始出题'}}</el-button><el-button v-if="vm.callId" :disabled="vm.busy" @click="vm.refresh">刷新生成状态</el-button><span v-if="vm.active" class="question-note" role="status">{{vm.state==='queued'?'出题任务排队中':'正在出题'}}，关闭界面后后台继续。</span></div>
      </section>
      <p v-else-if="vm.work" class="question-note">本场任务仅可查看已确认的历史题单。</p>
      <AgentCallsPanel v-if="vm.callId&&vm.work" :key="vm.callId+(vm.active?'-running':'-finished')" :target="{scope:'interview_questions',id:vm.work.draftId}" title="出题过程与调用记录" business :default-open="vm.active"/>
      <template v-if="vm.work?.editable&&(vm.candidates.length||vm.active||!vm.work.questions?.length)">
        <div class="question-list-heading"><h3>候选题目</h3><span class="question-note">{{vm.candidates.length}}题 · 修改后点击“选用”加入题目篮</span></div>
        <article v-for="(q,index) in vm.candidates" :key="q.id" class="hr-detail-section">
          <h3 class="question-heading"><span>候选题 {{Number(index)+1}}</span><el-tag v-if="vm.chosen(q)" type="success" effect="plain">已选用</el-tag></h3>
          <p class="question-note">所属职位：{{q.job?.title}} · {{dimensionLabels[q.dimension]}} · {{difficultyLabels[q.difficulty]}}</p>
          <InterviewQuestionEditor :question="q" :disabled="!vm.editable" @change="vm.edit" @minutes="vm.setMinutes(q,$event)"/>
          <div class="task-actions question-item-actions"><el-button type="primary" :plain="vm.chosen(q)" :disabled="!vm.editable" @click="vm.choose(q)">{{vm.chosen(q)?'取消选用':'选用'}}</el-button></div>
        </article>
        <section v-if="!vm.candidates.length" class="hr-detail-section"><el-empty :description="vm.active?'正在生成题目，请稍候':'设置出题要求后，点击“开始出题”'"/></section>
      </template>
    </div>
    <template #footer>
      <div class="question-footer">
        <span v-if="vm.work?.editable" class="question-note">已选用 {{vm.basket.length}} 题<span v-if="vm.dirty"> · 有未保存的调整</span></span>
        <div class="task-actions"><el-button :disabled="vm.busy" @click="close()">关闭</el-button><el-button v-if="vm.work?.editable" :disabled="!vm.editable" @click="vm.saveDraft">保存草稿</el-button><el-button v-if="vm.work?.editable" type="primary" @click="vm.basketOpen=true">查看题目篮（{{vm.basket.length}}）</el-button></div>
      </div>
    </template>
  </el-dialog>
  <el-dialog v-model="vm.basketOpen" title="题目篮 · 最终复选" class="hr-content-dialog interview-question-basket-dialog" fullscreen append-to-body :close-on-click-modal="false" :close-on-press-escape="!vm.busy" :show-close="!vm.busy">
    <el-alert v-if="vm.error" :title="vm.error" type="error" :closable="false" show-icon/>
    <section class="hr-detail-section">
      <h3>最终选题</h3>
      <dl class="recruitment-summary question-summary"><div><dt>已勾选题目</dt><dd>{{vm.final.length}}题</dd></div><div><dt>预计总用时</dt><dd>{{questionMinutes(vm.seconds)}}分钟</dd></div><div><dt>本场面试时长</dt><dd>{{vm.work?.durationMinutes}}分钟</dd></div></dl>
      <p class="question-note">只将最终勾选的题目和参考答案收入本场题单及公司题库，可继续编辑、移除和调整顺序。</p>
    </section>
    <article v-for="(q,index) in vm.basket" :key="q.id" class="hr-detail-section">
      <h3><el-checkbox-group v-model="vm.selected"><el-checkbox :value="String(q.id)" :disabled="!vm.editable">收录第{{Number(index)+1}}题</el-checkbox></el-checkbox-group></h3>
      <p class="question-note">所属职位：{{q.job?.title}} · {{dimensionLabels[q.dimension]}} · {{difficultyLabels[q.difficulty]}}</p>
      <InterviewQuestionEditor :question="q" :disabled="!vm.editable" @change="vm.edit" @minutes="vm.setMinutes(q,$event)"/>
      <div class="task-actions question-item-actions"><el-button :disabled="!vm.editable||index===0" @click="vm.move(index,-1)">上移</el-button><el-button :disabled="!vm.editable||index===vm.basket.length-1" @click="vm.move(index,1)">下移</el-button><el-button type="danger" plain :disabled="!vm.editable" @click="vm.remove(String(q.id))">移除</el-button></div>
    </article>
    <section v-if="!vm.basket.length" class="hr-detail-section"><el-empty description="题目篮为空，请先选用候选题目"/></section>
    <template #footer><div class="question-footer"><span class="question-note">已勾选 {{vm.final.length}} 题 · 预计 {{questionMinutes(vm.seconds)}} 分钟</span><div class="task-actions"><el-button :disabled="vm.busy" @click="vm.basketOpen=false">返回选题</el-button><el-button type="primary" :loading="vm.busy" :disabled="!vm.editable||!vm.final.length" @click="vm.confirm">确定并收入题库</el-button></div></div></template>
  </el-dialog>
</template>
<style scoped>
.questions-workspace{min-width:0}.question-summary{margin:0;gap:16px}.question-summary dt{font-size:13px;color:var(--el-text-color-secondary)}.question-summary dd{margin:6px 0 0;font-size:14px;color:var(--el-text-color-primary);overflow-wrap:anywhere}.question-config-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.question-config-grid :deep(.el-input-number),.question-config-grid :deep(.el-select){width:100%}.question-note{font-size:13px;line-height:1.8;color:var(--el-text-color-secondary)}.question-count{margin-left:8px;font-size:13px;font-weight:400;color:var(--el-text-color-secondary)}.question-list-heading,.question-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.question-list-heading h3{margin:0}.question-item-actions{justify-content:flex-end;margin-top:20px}.question-footer{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.question-footer>.task-actions{margin-left:auto}.question-history{padding:14px 0;border-bottom:1px solid var(--el-border-color-lighter)}.question-history:last-child{border-bottom:0;padding-bottom:0}.question-history summary{cursor:pointer;white-space:pre-wrap;overflow-wrap:anywhere;font-size:14px;line-height:1.8}.question-answer{white-space:pre-wrap;overflow-wrap:anywhere}.questions-workspace :deep(.agent-calls-panel){background:var(--el-bg-color)}
@media(max-width:720px){.question-config-grid{grid-template-columns:1fr;gap:0}.question-footer{align-items:flex-start}.question-footer>.task-actions{margin-left:0;width:100%;justify-content:flex-end}}
</style>
