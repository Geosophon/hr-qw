<script setup lang="ts">
import {interviewTime} from '@/domain/interviewTime'
import {ref,onMounted,computed} from 'vue'
import {dataset,useDataService,useMenuStore,type Row} from '@skzz/libs-base'
import {useRouter} from 'vue-router'
const service=useDataService('meetingList'),menus=useMenuStore(),router=useRouter()
const rows=ref<Row[]>([]),total=ref(0),busy=ref(false),error=ref(''),page=ref(1),query=ref(''),provider=ref(''),state=ref(''),dates=ref<[Date,Date]>(),sendState=ref(''),notificationState=ref(''),sortBy=ref('startAt'),sortOrder=ref('desc')
const canJoin=computed(()=>menus.buttons?.meetingList?.some(b=>b.buttonId==='rtcJoinToken'))
const names:Record<string,string>={livekit:'系统视频面试',wecom:'企业微信',tencent:'腾讯会议',manual:'手动链接',prepared:'已准备',open:'已开放',active:'进行中',ending:'结束处理中',ended:'已结束',cancelled:'已取消',pending:'等待处理',running:'处理中',blocked:'待配置或处理',unknown:'待核查',failed:'失败',auto_ready:'已准备',manual_ready:'已准备',waiting:'等待开始',interrupted:'转写中断',complete:'转写结束',partial:'转写有缺段',awaiting_confirmation:'待确认发送',submitted:'已确认发送',accepted:'渠道已受理',succeeded:'站内可见',retry_wait:'待重试'}
async function load(reset=false){
  if(reset)page.value=1
  busy.value=true
  try{
    const response=await service.button('search').query({'rtcMeeting.search':{page:page.value,pageSize:20,query:query.value,provider:provider.value,state:state.value,sendState:sendState.value,notificationState:notificationState.value,sortBy:sortBy.value,sortOrder:sortOrder.value,...(dates.value?{from:dates.value[0].toISOString(),to:dates.value[1].toISOString()}:{})}},{skipErrorMessage:true})
    const value=dataset(response,'rtcMeeting.search') as Row,data=(value?.data??value) as Row
    rows.value=data.rows;total.value=Number(data.total);error.value=''
  }catch(cause){error.value=cause instanceof Error?cause.message:'会议列表读取失败'}finally{busy.value=false}
}
function sort(value:{prop?:string;order?:string}){sortBy.value=value.prop||'startAt';sortOrder.value=value.order==='ascending'?'asc':'desc';void load(true)}
function date(value:unknown){return value?new Date(String(value)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}):'—'}
onMounted(()=>load())
</script>
<template><zz-page list-title="面试会议" :list-count="total" v-loading="busy">
  <template #description><p>集中查看各渠道面试安排。原会议渠道继续使用。</p></template>
  <template #condition><div class="meeting-filters">
    <el-input v-model="query" placeholder="候选人或职位" clearable @keyup.enter="load(true)"/>
    <el-select v-model="provider" placeholder="全部渠道" clearable><el-option v-for="item in ['livekit','wecom','tencent','manual']" :key="item" :label="names[item]" :value="item"/></el-select>
    <el-select v-model="state" placeholder="全部系统会议状态" clearable><el-option v-for="item in ['prepared','active','ending','ended','cancelled']" :key="item" :label="names[item]" :value="item"/></el-select>
    <el-date-picker v-model="dates" type="datetimerange" start-placeholder="开始时间起" end-placeholder="开始时间止（不含）"/><el-select v-model="sendState" placeholder="全部发送确认" clearable><el-option v-for="item in ['awaiting_confirmation','submitted','cancelled']" :key="item" :label="names[item]" :value="item"/></el-select><el-select v-model="notificationState" placeholder="最近通知任务状态" clearable><el-option v-for="item in ['pending','running','blocked','failed','retry_wait','unknown','accepted','succeeded','cancelled']" :key="item" :label="names[item]" :value="item"/></el-select><el-button type="primary" @click="load(true)">查询</el-button>
  </div><el-alert v-if="error" :title="error" type="error" :closable="false"/></template>
  <template #grid><el-table :data="rows" stripe @sort-change="sort">
    <el-table-column prop="candidateName" sortable="custom" label="候选人" min-width="120"/>
    <el-table-column prop="jobTitle" label="职位" min-width="180"/>
    <el-table-column prop="startAt" sortable="custom" label="开始时间" min-width="180"><template #default="{row}">{{interviewTime(row.startAt)}}</template></el-table-column>
    <el-table-column label="会议渠道" min-width="130"><template #default="{row}">{{names[row.meetingProvider||'manual']||row.meetingProvider}}</template></el-table-column>
    <el-table-column label="会议状态" min-width="130"><template #default="{row}">{{names[row.rtcState||row.meetingState]||row.meetingState}}</template></el-table-column>
    <el-table-column label="转写" min-width="140"><template #default="{row}">{{row.meetingProvider==='livekit'?(names[row.transcriptionState]||'未开始'):'渠道未提供'}}</template></el-table-column>
    <el-table-column label="发送确认" min-width="130"><template #default="{row}">{{names[row.sendState]||'渠道未提供'}}</template></el-table-column><el-table-column label="最近通知任务" min-width="140"><template #default="{row}">{{names[row.notificationState]||'暂无任务'}}</template></el-table-column><el-table-column label="在线 / 照片" min-width="130"><template #default="{row}">{{row.onlineCount==null?'渠道未提供':row.onlineCount+'人 / '+row.captureCount+'张'}}</template></el-table-column>
    <el-table-column label="操作" width="150"><template #default="{row}"><el-button v-if="row.meetingProvider==='livekit'&&canJoin" link type="primary" @click="router.push('/live-interview/'+row.id+'?menu=meetingList')">面试工作台</el-button><span v-else>从面试安排查看</span></template></el-table-column>
  </el-table><el-pagination v-model:current-page="page" :page-size="20" :total="total" layout="prev,pager,next,total" @current-change="load()"/></template>
</zz-page></template>
<style scoped>.meeting-filters{display:flex;flex-wrap:wrap;gap:12px;margin-bottom:12px}.meeting-filters>.el-input{width:230px}.meeting-filters>.el-select{width:180px}.el-pagination{margin-top:16px}</style>
