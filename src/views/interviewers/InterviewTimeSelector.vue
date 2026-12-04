<script setup lang="ts">
import 'dayjs/locale/zh-cn'
import {computed,ref,watch} from 'vue'
import type {Row} from '@skzz/libs-base'
import {nextManualStart,type InterviewerAvailability} from './schedulingRange'
import {initialTimeChoices,nextTimeChoice,timePeriod,timePeriodLabel,timeChoiceLabel,timeSlotValue,timeSlotOptions,customTimeValue,customTimeStart} from './interviewTimeChoices'

const props=defineProps<{ranges:Row[];single?:boolean;initialSlot?:Row|null;defaultDuration?:number;allowCustom?:boolean;availability?:InterviewerAvailability|null}>()
type Choice={key:number;rangeIndex:number;start:Date|null;duration:number|null}
const choices=ref<Choice[]>([]),error=ref(''),durationMinutes=ref<number|null>(30)
let nextKey=0
const canAdd=computed(()=>!props.single&&(props.allowCustom?choices.value.length<3000:!!nextTimeChoice(props.ranges as {startAt:unknown;endAt:unknown}[],durationMinutes.value??30,choices.value,undefined,true)))
function add(){
  if(props.single&&choices.value.length)return
  if(props.allowCustom){
    try{
      const start=nextManualStart(choices.value,undefined,props.availability,durationMinutes.value)
      choices.value.push({key:++nextKey,rangeIndex:-1,start,duration:durationMinutes.value})
      error.value=start?'':'暂无符合面试官设置的可用默认时段，请手动填写开始时间'
    }catch(e){error.value=e instanceof Error?e.message:'默认时段生成失败'}
    return
  }
  const next=nextTimeChoice(props.ranges as {startAt:unknown;endAt:unknown}[],durationMinutes.value??30,choices.value,undefined,true)
  if(next){choices.value.push({key:++nextKey,...next,duration:durationMinutes.value});error.value=''}
}
function slotOptions(choice:Choice){return timeSlotOptions(props.ranges as {startAt:unknown;endAt:unknown}[],durationMinutes.value,choices.value,choice)}
function changeSlot(choice:Choice,value:string){const option=slotOptions(choice).find(option=>option.value===value);if(!option||option.disabled)return;choice.rangeIndex=option.rangeIndex;choice.start=new Date(option.start);choice.duration=durationMinutes.value;error.value=''}
function maxDuration(choice:Choice){if(props.allowCustom&&choice.rangeIndex===-1)return 43200;const range=props.ranges[choice.rangeIndex];if(!range)return 1;return Math.max(1,Math.floor((new Date(range.endAt).getTime()-(choice.start?.getTime()||0))/60000))}
const durationLimit=computed(()=>props.allowCustom?43200:choices.value.length?Math.min(...choices.value.map(maxDuration)):720)
watch(durationMinutes,value=>{
  for(const choice of choices.value){
    choice.duration=value
    const range=props.ranges[choice.rangeIndex],start=choice.start?.getTime()
    // Extending an offered interval keeps its start and makes it a self-entered time.
    if(props.allowCustom&&range&&start!=null&&Number.isFinite(start)&&value!=null&&Number.isInteger(value)&&value>0&&value<=43200&&start+value*60000>new Date(range.endAt).getTime())choice.rangeIndex=-1
  }
  error.value=''
},{flush:'sync'})
function validate(){
  error.value=''
  if(!choices.value.length){error.value=props.ranges.length?'请至少保留一个面试时间':'暂无可用面试时间，请联系HR重新安排';return null}
  if(props.single&&choices.value.length!==1){error.value='请选择唯一的具体面试时间';return null}
  const seen=new Set<number>(),intervals:{start:number;end:number}[]=[],selections:{startAt:string;durationMinutes:number}[]=[]
  for(const choice of choices.value){
    const range=props.ranges[choice.rangeIndex],start=choice.start?.getTime(),duration=choice.duration
    if((!range&&!(props.allowCustom&&choice.rangeIndex===-1))||start==null||!Number.isFinite(start)||duration==null||!Number.isInteger(duration)||duration<1){error.value='请选择开始时间，面试时长须为正整数分钟';return null}
    const custom=props.allowCustom&&choice.rangeIndex===-1
    const begin=range?new Date(range.startAt).getTime():0,end=range?new Date(range.endAt).getTime():0
    if(!custom&&(start<begin||start+duration*60000>end)){error.value='面试开始和结束时间须在所选空闲范围内';return null}
    if(choice.start!.getSeconds()||choice.start!.getMilliseconds()){error.value='面试开始时间须精确到分钟';return null}
    const period=timePeriod(choice.start)!,finish=start+duration*60000
    if(!custom&&seen.has(period)){error.value='每个时间段请选择不同日期的上午或下午';return null}
    if(intervals.some(item=>start<item.end&&finish>item.start)){error.value='时间段发生重叠，请调整开始时间或面试时长';return null}
    if(!custom)seen.add(period);intervals.push({start,end:finish});selections.push({startAt:choice.start!.toISOString(),durationMinutes:duration})
  }
  return selections
}
watch([()=>props.ranges,()=>props.single,()=>props.initialSlot,()=>props.defaultDuration],()=>{error.value='';choices.value=initialTimeChoices(props.ranges as {startAt:unknown;endAt:unknown}[],props.defaultDuration,props.single,props.initialSlot as {startAt:unknown;endAt:unknown}|null).map(choice=>({key:++nextKey,...choice}));durationMinutes.value=props.initialSlot?choices.value[0]?.duration??props.defaultDuration??30:choices.value.length?Math.min(...choices.value.map(choice=>choice.duration??30)):props.defaultDuration??30;for(const choice of choices.value)choice.duration=durationMinutes.value},{immediate:true})
defineExpose({validate})
</script>

<template>
  <section class="interview-time-selector" :aria-label="single?'选择面试时间':'提供可面试时段'">
    <p class="time-hint">{{single?'请选择一个面试时间段。':allowCustom?'请提供多个您可参加的面试时段，供 HR 和应聘者选择具体时间。默认预选可用时段；可增加时段并修改日期、开始时间和面试时长，手动填写不受可用时间范围限制。':'请提供多个可面试时段，供 HR 和应聘者选择具体时间。默认预选三段；每段均可更换日期及上午、下午，并选择范围内的其他开始时间，也可增加时间段。'}}以下时间均为北京时间。</p>
    <el-alert v-if="error" :title="error" type="error" :closable="false"/>
    <article v-if="ranges.length||allowCustom" class="time-choice">
      <div v-for="(choice,index) in choices" :key="choice.key" class="time-row">
        <div v-if="allowCustom&&choice.rangeIndex===-1" class="custom-time"><el-date-picker :model-value="customTimeValue(choice.start)" type="datetime" value-format="YYYY-MM-DDTHH:mm" format="YYYY-MM-DD ddd HH:mm" date-format="YYYY-MM-DD ddd" :show-seconds="false" placeholder="自填开始时间（北京时间）" :aria-label="`第${index+1}段面试开始时间（北京时间）`" @update:model-value="choice.start=customTimeStart($event);error=''"/><span v-if="choice.start" class="time-hint">{{timeChoiceLabel(choice.start,durationMinutes)}}</span></div>
        <el-select v-else :model-value="timeSlotValue(choice)" :aria-label="`第${index+1}段面试时间`" filterable @update:model-value="changeSlot(choice,$event)"><el-option v-for="option in slotOptions(choice)" :key="option.value" :value="option.value" :label="option.label" :disabled="option.disabled"/></el-select>
        <el-button v-if="!single" link type="danger" :aria-label="`移除第${index+1}段时间`" @click="choices.splice(index,1)">移除</el-button>
      </div>
      <el-button v-if="!single" :disabled="!canAdd" plain @click="add">增加时间段</el-button>
      <p v-if="!single&&!allowCustom&&!canAdd" class="time-hint">其余日期的上午、下午暂无可用时间。</p>
      <div class="duration-field"><label for="interview-duration">面试时长（分钟）</label><el-input-number id="interview-duration" v-model="durationMinutes" :min="1" :max="durationLimit" :precision="0" :step="5" aria-label="面试时长（分钟）"/></div>
    </article>
    <el-empty v-else description="暂无连续空闲范围，请联系HR重新安排"/>
  </section>
</template>
<style scoped>
.time-hint{font-size:13px;line-height:1.8;color:#64748b}.time-choice{margin:14px 0}.time-row{display:grid;grid-template-columns:minmax(0,1fr) auto;align-items:center;gap:12px;margin-bottom:16px}.custom-time{display:flex;flex-direction:column;min-width:0}.custom-time :deep(.el-date-editor){width:100%;min-width:0}.time-row strong{font-size:14px;font-weight:500}.time-row .el-select{width:100%;min-width:0}.duration-field{display:flex;align-items:center;gap:14px;margin-top:20px;font-size:14px}@media(max-width:720px){.time-row{grid-template-columns:minmax(0,1fr) auto;gap:8px}.duration-field{flex-wrap:wrap}}
</style>
