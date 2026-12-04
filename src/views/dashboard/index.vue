<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import { onMounted, onBeforeUnmount, ref, computed } from 'vue'
import { useDataService, dataset, useMenuStore } from '@skzz/libs-base'
import { useRouter } from 'vue-router'
import { OfficeBuilding, Calendar, CircleCheck, Tickets, Clock, EditPen, ArrowRight, Setting, Document } from '@element-plus/icons-vue'
const funnel = ref<any>(), error = ref(false), loading = ref(false)
const router = useRouter(), menus = useMenuStore()
const shortcuts = computed(() => (menus.getMenuTree || []).flatMap((m: any) => m.children || []).filter((m: any) => !Number(m.isHidden || m.meta?.isHidden || 0)).map((m: any) => ({ title: m.menuName || m.meta?.title, path: m.routerPath || m.path })))
const summary = computed(() => funnel.value?.summary)
const todos = computed(() => funnel.value?.todos)
const personal = computed(() => funnel.value?.scope === '本人面试任务')
const personalMetrics = [
  { key: 'pendingConfirmation', title: '待确认时间', note: '等待本人确认面试时间' },
  { key: 'awaitingCandidate', title: '待应聘者确认', note: '本人已确认，等待应聘者' },
  { key: 'pendingInterview', title: '待面试', note: '已确认，尚未完成' },
  { key: 'pendingEvaluation', title: '待评价', note: '面试完成，待提交评价' },
]
function count(value: unknown) { return value == null ? '—' : Number(value).toLocaleString('zh-CN') }
function roundLabel(value: unknown) { const round = Number(value); return round === 1 ? '初面' : round === 2 ? '二面' : round === 3 ? '三面' : `第${round}轮面试` }
function appointmentState(value: string) { return ({ confirmed: '已确认', completed: '已完成', no_show: '未参加' } as Record<string, string>)[value] || value }
function funnelWidth(count:any){const total=Number(funnel.value?.funnel?.[0]?.count||0);return total?Math.min(100,Number(count)/total*100)+'%':'0%'}
async function load() {
  loading.value = true; error.value = false
  try {
    const response: any = await useDataService('dashboard').button('search').query({'recruitment.dashboard':{}})
    const counters: any = dataset(response, 'recruitment.dashboard')
    const value = counters?.data ?? counters
    if (!value || !Array.isArray(value.stages)) throw new Error('招聘统计响应不完整')
    funnel.value = value
  } catch { funnel.value = undefined; error.value = true } finally { loading.value = false }
}
onMounted(() => { load(); window.addEventListener('hr:refresh-page', load) })
onBeforeUnmount(() => window.removeEventListener('hr:refresh-page', load))
</script>
<template>
  <section class="page-shell">
    <header class="page-heading dashboard-heading"><div><p class="eyebrow">HR WORKBENCH</p><div class="dashboard-title-row"><h1>欢迎使用招聘工作台</h1><p class="dashboard-description">集中处理招聘事务，让每一次人才沟通有序推进。</p></div></div><el-button :loading="loading" @click="load">刷新</el-button></header>
    <el-alert v-if="error" title="招聘统计加载失败，请刷新重试。" type="error" :closable="false" />
    <el-alert v-else-if="funnel?.enabled === false" title="招聘流程暂未启用，统计暂不可用。" type="info" :closable="false" />
    <div v-if="personal" class="dashboard-stats" v-loading="loading">
      <button v-for="item in personalMetrics" :key="item.key" class="status-tile personal-tile" @click="router.push('/my-interview/tasks')"><span class="status-name"><el-icon><Calendar /></el-icon>{{ item.title }}</span><strong class="metric-value">{{ count(funnel?.personalSummary?.[item.key]) }}</strong><small>{{ item.note }}</small></button>
    </div>
    <div v-if="!personal" class="dashboard-stats" v-loading="loading">
      <article class="status-tile" title="当前已发布且未归档的职位数量"><span class="status-name"><el-icon><OfficeBuilding /></el-icon>在招职位</span><strong class="metric-value">{{ count(summary?.activeJobs) }}</strong><small>当前正在招聘的职位</small></article>
      <article class="status-tile" title="累计收到的线上与线下简历文件，按文件去重；解析版本和关联投递不重复计数"><span class="status-name"><el-icon><Document /></el-icon>已收简历</span><strong class="metric-value">{{ count(summary?.receivedResumes) }}</strong><small>本月收到 {{ count(summary?.receivedThisMonth) }} 份</small></article>
      <article class="status-tile" title="本月有正式通过结果的投递数，按投递去重；进入下一轮和仅初筛通过不计入，不代表最终录用"><span class="status-name"><el-icon><CircleCheck /></el-icon>面试通过</span><strong class="metric-value">{{ count(summary?.passedThisMonth) }}</strong><small>本月正式通过 · 按投递去重</small></article>
      <article class="status-tile" title="授权岗位已发出的Offer投递数量，重发版本不重复计数"><span class="status-name"><el-icon><Tickets /></el-icon>Offer 数量</span><strong class="metric-value">{{ count(summary?.offerCount) }}</strong><small>已发出 · 按投递去重</small></article>
    </div>
    <div v-if="!personal" class="dashboard-stats dashboard-todos" v-loading="loading">
      <article class="status-tile" title="当前待初筛或待初筛复核的投递数量"><span class="status-name"><el-icon><Document /></el-icon>待初筛</span><strong class="metric-value">{{ count(todos?.pendingScreening) }}</strong><small>初筛及复核阶段</small></article>
      <article class="status-tile" title="待安排本轮面试或排期尚待双方确认的投递数量，不包含仅面试通过、未明确进入下一轮的投递"><span class="status-name"><el-icon><Calendar /></el-icon>待安排</span><strong class="metric-value">{{ count(todos?.pendingScheduling) }}</strong><small>待排期或待确认时间</small></article>
      <article class="status-tile" title="本轮面试已安排、尚未完成的投递数量，包含正在进行的面试，覆盖所有轮次"><span class="status-name"><el-icon><Clock /></el-icon>待面试</span><strong class="metric-value">{{ count(todos?.pendingInterview) }}</strong><small>已安排，尚未完成</small></article>
      <article class="status-tile" title="当前面试完成后待评价或待复核的投递数量，覆盖所有轮次"><span class="status-name"><el-icon><EditPen /></el-icon>待评价</span><strong class="metric-value">{{ count(todos?.pendingEvaluation) }}</strong><small>待评价或待复核结果</small></article>
      <article class="status-tile"><span class="status-name"><el-icon><Tickets /></el-icon>待发 Offer</span><strong class="metric-value">{{ count(todos?.pendingOffer) }}</strong><small>内部录用通过 · 待正式发出</small></article>
    </div>
    <div class="content-grid content-grid--wide">
      <article class="section-card"><header class="section-card__head"><div class="section-title"><el-icon><Document /></el-icon><h2>{{ personal ? '今日面试' : '招聘待办' }}</h2></div></header><div class="section-body" v-if="funnel?.today?.length"><p v-for="appointment in funnel.today" :key="appointment.id">{{interviewTime(appointment.startAt)}} · {{roundLabel(appointment.roundNo)}} · {{ personal ? `${appointment.candidateName} · ${appointment.jobTitle} · ` : '' }}{{appointmentState(appointment.state)}}</p></div><div class="empty-work" v-else><el-icon><Document /></el-icon><strong>{{ error || (!summary && !personal) ? '今日面试统计暂不可用' : '今日暂无已确认面试' }}</strong><p>{{ personal ? '可从面试任务查看全部安排、确认时间和提交评价。' : '投递、复核和排期请从招聘管理进入。' }}</p></div></article>
      <article class="section-card"><header class="section-card__head"><div class="section-title"><el-icon><Setting /></el-icon><h2>常用入口</h2></div></header><div class="section-body"><div class="shortcut-list"><button v-for="item in shortcuts" :key="item.path" class="shortcut-link" @click="router.push(item.path)"><span><el-icon><Setting /></el-icon>{{ item.title }}</span><el-icon><ArrowRight /></el-icon></button></div></div></article>
    </div>
    <article v-if="funnel?.funnel?.length" class="section-card recruitment-funnel"><header class="section-card__head"><h2>招聘漏斗</h2><small>最近 {{funnel.funnelCohortDays}} 天提交的申请</small></header><div class="section-body"><p class="funnel-caption">按处理历史统计到达阶段的申请数，同一申请重复预约或处理不重复计数。进入初面复核包含需人工处理的技术中断。</p><p v-if="funnel.developmentOnly" class="funnel-caption">当前包含合成联调记录，不作为真实招聘经营数据。</p><div v-for="step in funnel.funnel" :key="step.key" class="funnel-row"><span>{{step.label}}</span><div class="funnel-track"><i :style="{width:funnelWidth(step.count)}"/></div><strong>{{step.count}}</strong></div></div></article>
    <footer class="dashboard-footer">智子HR招聘系统 · 人才与机会，在这里相遇</footer>
  </section>
</template>

<style scoped>
.personal-tile{text-align:left;font:inherit;cursor:pointer}.personal-tile:hover{border-color:var(--wecom-primary)}
.dashboard-heading>div{min-width:0}
.dashboard-heading>.el-button{flex-shrink:0}
.dashboard-title-row{display:flex;align-items:baseline;flex-wrap:wrap;gap:6px 14px}
.dashboard-title-row h1{margin:0}
.dashboard-heading .dashboard-description{color:var(--wecom-ink-3);font-size:12px}
.dashboard-stats{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
.dashboard-todos{grid-template-columns:repeat(5,minmax(0,1fr))}
.dashboard-stats .status-tile{min-width:0}
.dashboard-stats .status-name{flex-wrap:wrap}
.dashboard-stats .status-name>.el-icon{color:var(--wecom-primary)}
.dashboard-stats .metric-value{font-size:28px;font-variant-numeric:tabular-nums;line-height:1.2}
.dashboard-stats small{line-height:1.6}
.metric-note{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.metric-pending .metric-value{color:var(--wecom-ink-3)}
.recruitment-funnel{margin-top:24px}.recruitment-funnel h2{font-size:16px;margin:0}.recruitment-funnel small,.funnel-caption{font-size:12px;color:#94a3b8;line-height:1.8}.funnel-row{display:grid;grid-template-columns:120px minmax(0,1fr) 40px;align-items:center;gap:14px;padding:10px 0;font-size:13px;color:#64748b}.funnel-track{height:12px;background:#eff6ff;border-radius:8px;overflow:hidden}.funnel-track i{display:block;height:100%;background:#2563eb;border-radius:8px}.funnel-row strong{text-align:right;color:#334155}
@media(max-width:1200px){.dashboard-stats{grid-template-columns:repeat(2,minmax(0,1fr))}.dashboard-todos{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media(max-width:720px){.dashboard-stats{grid-template-columns:repeat(2,minmax(0,1fr));gap:10px}.dashboard-stats .metric-value{font-size:24px}.funnel-row{grid-template-columns:98px minmax(0,1fr) 30px;gap:8px}.recruitment-funnel .section-card__head{flex-wrap:wrap;gap:6px}}
@media(max-width:380px){.dashboard-stats{grid-template-columns:1fr}}
</style>
