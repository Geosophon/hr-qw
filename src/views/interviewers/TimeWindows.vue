<script setup lang="ts">
import {computed,ref,toRaw,watch} from 'vue'
import {expandWeeklyWindows,groupWeeklyWindows,weeklyWindowError,type WeekdaySelection,type WeeklyWindow} from './weeklyWindows'
import type {Row} from '@skzz/libs-base'
const model=defineModel<Row>({required:true})
const windows=computed<WeeklyWindow[]>(()=>Array.isArray(model.value.windows)?model.value.windows:[])
const exceptions=computed<Row[]>(()=>Array.isArray(model.value.exceptions)?model.value.exceptions:[])
const days=['周一','周二','周三','周四','周五','周六','周日']
const times=Array.from({length:96},(_,i)=>`${String(Math.floor(i/4)).padStart(2,'0')}:${String(i%4*15).padStart(2,'0')}`)
type ScheduleGroup = WeekdaySelection & { key: number }
const groups=ref<ScheduleGroup[]>([])
let nextKey=0
let writtenWindows:WeeklyWindow[]|null=null
watch(()=>model.value.windows,()=>{
  if(toRaw(model.value.windows)!==writtenWindows)groups.value=groupWeeklyWindows(windows.value).map(group=>({...group,key:nextKey++}))
},{immediate:true,flush:'sync'})
const expandedWindows=computed(()=>expandWeeklyWindows(groups.value))
const windowError=computed(()=>{
  if(groups.value.some(group=>!group.weekdays.length))return '请为每行至少选择一个星期。'
  if(groups.value.some(group=>!group.times.length))return '请为每行至少添加一个时间段。'
  return weeklyWindowError(expandedWindows.value)
})
defineExpose({validate:()=>!windowError.value})
function updateWindows(){
  writtenWindows=expandedWindows.value
  model.value={...model.value,windows:writtenWindows}
}
function addRow(){groups.value.push({key:nextKey++,weekdays:[1,2,3,4,5],times:[{start:'09:00',end:'12:00'}]});updateWindows()}
function groupDaysLabel(group:ScheduleGroup){return [...group.weekdays].sort((a,b)=>a-b).map(day=>days[day-1]).join('、')}
function addTime(group:ScheduleGroup){
  const latestEnd=group.times.reduce((latest,time)=>Math.max(latest,time.end?Number(time.end.slice(0,2))*60+Number(time.end.slice(3)):0),0)
  const start=group.times.length?Math.max(14*60,latestEnd):9*60
  const clock=(minute:number)=>`${String(Math.floor(minute/60)).padStart(2,'0')}:${String(minute%60).padStart(2,'0')}`
  group.times.push(start<1440?{start:clock(start),end:clock(Math.min(start+4*60,1440))}:{start:'',end:''})
  updateWindows()
}
function removeTime(group:ScheduleGroup,index:number){group.times.splice(index,1);updateWindows()}
function removeRow(key:number){groups.value=groups.value.filter(group=>group.key!==key);updateWindows()}
function addException(){model.value={...model.value,exceptions:[...(model.value.exceptions||[]),{date:'',start:'09:00',end:'18:00',available:false,reason:''}]}}
function remove(key:'exceptions',index:number){model.value={...model.value,[key]:(model.value[key]||[]).filter((_:any,i:number)=>i!==index)}}
</script>
<template>
  <section class="time-section"><div class="time-heading"><h3>一般可面试时间</h3><el-button plain @click="addRow">添加整行</el-button></div><p class="time-hint">左侧勾选适用的星期，右侧设置这些天共用的多个时段。不同天需要不同时间时，添加一行单独设置。按北京时间填写，跨夜请拆成两天。</p>
    <el-alert v-if="windowError" :title="windowError" type="error" :closable="false" show-icon/>
    <el-empty v-if="!groups.length" description="暂无一般可用时间，排期时需要另行确认" :image-size="60"/>
    <article v-for="(group,index) in groups" :key="group.key" class="schedule-card" :aria-label="`第${index+1}行时间设置`">
      <div class="schedule-heading"><span>时间设置 {{index+1}}</span><el-button link type="danger" :aria-label="`删除第${index+1}行`" @click="removeRow(group.key)">删除整行</el-button></div>
      <div class="schedule-columns">
        <div class="weekday-selection"><div class="column-heading">选择星期（可多选）</div><el-checkbox-group v-model="group.weekdays" :aria-label="`第${index+1}行选择星期`" @change="updateWindows"><el-checkbox v-for="(day,i) in days" :key="i" :value="i+1" border>{{day}}</el-checkbox></el-checkbox-group></div>
        <div class="daily-times"><div class="column-heading daily-heading"><span>每日时间段</span><el-button link type="primary" :aria-label="`第${index+1}行添加时段`" @click="addTime(group)">添加时段</el-button></div>
          <div v-for="(time,timeIndex) in group.times" :key="timeIndex" class="daily-time-row"><el-select v-model="time.start" :aria-label="`第${index+1}行第${timeIndex+1}段开始时间`" placeholder="开始时间" @change="updateWindows"><el-option v-for="option in times" :key="option" :label="option" :value="option"/></el-select><span>至</span><el-select v-model="time.end" :aria-label="`第${index+1}行第${timeIndex+1}段结束时间`" placeholder="结束时间" @change="updateWindows"><el-option v-for="option in [...times,'24:00']" :key="option" :label="option" :value="option"/></el-select><el-button link type="danger" :aria-label="`删除第${index+1}行第${timeIndex+1}个时段`" @click="removeTime(group,timeIndex)">删除时段</el-button></div>
          <p v-if="!group.times.length" class="empty-times">暂无时间段，请点击“添加时段”。</p>
        </div>
      </div>
      <p class="schedule-summary">{{groupDaysLabel(group)||'尚未选择星期'}}{{group.times.length?'，每天 '+group.times.map(time=>(time.start||'未设置')+'–'+(time.end||'未设置')).join('、'):''}}</p>
    </article>
  </section>
  <section class="time-section"><div class="time-heading"><h3>指定日期的例外</h3><el-button plain @click="addException">添加日期例外</el-button></div><p class="time-hint">可设置临时不可用或额外可用时间。已经确认的面试需要另行改期。</p>
    <article v-for="(exception,index) in exceptions" :key="index" class="exception-row"><el-date-picker v-model="exception.date" type="date" value-format="YYYY-MM-DD" placeholder="选择日期" :aria-label="`第${index+1}个例外日期`"/><el-select v-model="exception.available" :aria-label="`第${index+1}个例外类型`"><el-option label="临时不可用" :value="false"/><el-option label="额外可用" :value="true"/></el-select><el-select v-model="exception.start" :aria-label="`第${index+1}个例外开始时间`"><el-option v-for="time in times" :key="time" :label="time" :value="time"/></el-select><el-select v-model="exception.end" :aria-label="`第${index+1}个例外结束时间`"><el-option v-for="time in [...times,'24:00']" :key="time" :label="time" :value="time"/></el-select><el-input v-model="exception.reason" maxlength="200" placeholder="时间说明（选填）"/><el-button link type="danger" @click="remove('exceptions',index)">移除</el-button></article>
  </section>
</template>
<style scoped>
.time-section{border-top:1px solid #e2e8f0;margin-top:20px;padding-top:14px}
.time-heading,.schedule-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}
.time-heading h3{font-size:15px;margin:0}
.time-hint{color:#94a3b8;font-size:13px;line-height:1.7}
.schedule-card{border:1px solid #e2e8f0;border-radius:10px;padding:14px;margin:12px 0;background:#f8fafc}
.schedule-heading{margin-bottom:12px;font-size:13px;font-weight:600;color:#334155}
.schedule-columns{display:grid;grid-template-columns:250px minmax(0,1fr);gap:24px}
.column-heading{min-height:28px;margin-bottom:8px;font-size:13px;color:#475569;display:flex;align-items:center}
.weekday-selection :deep(.el-checkbox-group){display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
.weekday-selection :deep(.el-checkbox){margin:0;width:100%;padding:0 10px;background:#fff}
.weekday-selection :deep(.el-checkbox.is-checked){background:#eff6ff}
.weekday-selection :deep(.el-checkbox__label){padding-left:6px}
.daily-times{min-width:0}
.daily-heading{justify-content:space-between;gap:12px}
.daily-time-row{display:grid;grid-template-columns:minmax(0,1fr) 20px minmax(0,1fr) 64px;gap:8px;align-items:center;margin:8px 0}
.schedule-summary,.empty-times{color:#64748b;font-size:12px;line-height:1.7;margin:10px 0 0}
.exception-row{display:grid;grid-template-columns:1.4fr 1.2fr 1fr 1fr 1.5fr 50px;gap:8px;margin:12px 0}
.exception-row :deep(.el-date-editor){width:100%}
@media(max-width:720px){
  .schedule-columns{grid-template-columns:minmax(0,1fr);gap:16px}
  .weekday-selection :deep(.el-checkbox-group){grid-template-columns:repeat(4,minmax(0,1fr))}
  .weekday-selection :deep(.el-checkbox){padding:0 6px}
  .exception-row{grid-template-columns:1fr 1fr;border:1px solid #e2e8f0;border-radius:10px;padding:12px}
  .time-heading{align-items:flex-start}
  .exception-row :deep(.el-input){min-width:0}
}
</style>
