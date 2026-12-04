export type TimeRange={startAt:unknown;endAt:unknown}
export type TimeChoice={rangeIndex:number;start:Date|null;duration:number|null}
const minute=60000,halfDay=12*60*minute,offset=8*60*minute
const clockFormatter=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',hour:'2-digit',minute:'2-digit',hour12:false})
function millis(value:unknown){return typeof value==='number'?value:value instanceof Date?value.getTime():new Date(String(value)).getTime()}
export function timePeriod(value:unknown){const time=millis(value);return Number.isFinite(time)?Math.floor((time+offset)/halfDay):undefined}
export function timePeriodLabel(value:unknown){const time=millis(value);if(!Number.isFinite(time))return '待选择时间';const local=new Date(time+offset);return `${local.toISOString().slice(0,10)} 周${'日一二三四五六'[local.getUTCDay()]} ${local.getUTCHours()<12?'上午':'下午'}`}
function duration(value?:number){return value!=null&&Number.isInteger(value)&&value>0?value:30}

/** Pick another half-day, keeping every submitted interval inside a real free range. */
export function nextTimeChoice(ranges:TimeRange[],defaultDuration:number|undefined,existing:TimeChoice[],preferredRange?:number,requireDuration=false):TimeChoice|undefined {
 const used=new Set(existing.map(choice=>timePeriod(choice.start))),minutes=duration(defaultDuration)
 const candidates:{choice:TimeChoice;period:number;fits:boolean}[]=[]
 ranges.forEach((range,rangeIndex)=>{
  if(preferredRange!=null&&rangeIndex!==preferredRange)return
  const from=Math.ceil(millis(range.startAt)/minute)*minute,to=Math.floor(millis(range.endAt)/minute)*minute
  if(!Number.isFinite(from)||!Number.isFinite(to)||to<=from)return
  for(let boundary=(Math.floor((from+offset)/halfDay)+1)*halfDay-offset,start=from;start<to;start=boundary,boundary+=halfDay){
   const period=timePeriod(start)!,end=Math.min(to,boundary)
   if(used.has(period))continue
   let selected=start
   // A preserved candidate confirmation may extend into the following half-day.
   for(const occupied of [...existing].sort((a,b)=>millis(a.start)-millis(b.start))){const begin=millis(occupied.start),finish=begin+(occupied.duration||0)*minute;if(selected<finish&&selected+Math.min(minutes*minute,end-selected)>begin)selected=finish}
   const available=Math.floor((end-selected)/minute)
   if(available<1||requireDuration&&available<minutes)continue
   candidates.push({period,fits:available>=minutes,choice:{rangeIndex,start:new Date(selected),duration:Math.min(minutes,available)}})
  }
 })
 candidates.sort((a,b)=>a.period-b.period||Number(b.fits)-Number(a.fits)||millis(a.choice.start)-millis(b.choice.start))
 return candidates[0]?.choice
}

export function initialTimeChoices(ranges:TimeRange[],defaultDuration?:number,single=false,initialSlot?:TimeRange|null):TimeChoice[]{
 const choices:TimeChoice[]=[]
 if(initialSlot){const from=millis(initialSlot.startAt),to=millis(initialSlot.endAt),minutes=(to-from)/minute
  const rangeIndex=ranges.findIndex(range=>from>=millis(range.startAt)&&to<=millis(range.endAt))
  if(rangeIndex>=0&&Number.isFinite(from)&&from%minute===0&&Number.isInteger(minutes)&&minutes>0)choices.push({rangeIndex,start:new Date(from),duration:minutes})
 }
 while(choices.length<(single?1:3)){const next=nextTimeChoice(ranges,defaultDuration,choices);if(!next)break;choices.push(next)}
 return choices
}

/** Display the actual submitted interval, preserving its start when duration changes. */
export function timeChoiceLabel(start:unknown,minutes:number|null|undefined):string {
 const from=millis(start)
 if(!Number.isFinite(from)||minutes==null||!Number.isInteger(minutes)||minutes<1)return '请选择有效的面试时长'
 const clock=(time:number)=>clockFormatter.format(new Date(time))
 return `${clock(from)} — ${clock(from+minutes*minute)}`
}

export type TimeRangeOption={value:string;label:string;rangeIndex:number;start:number;disabled:boolean}
export function timeRangeValue(choice:TimeChoice):string {return `${choice.rangeIndex}:${timePeriod(choice.start)}`}
function overlaps(start:number,minutes:number,others:TimeChoice[]){return others.some(other=>{const begin=millis(other.start),end=begin+(other.duration||0)*minute;return start<end&&start+minutes*minute>begin})}

/** Every available date/half-day remains selectable, except ones used by another row. */
export function timeRangeOptions(ranges:TimeRange[],minutes:number|null|undefined,choices:TimeChoice[],current:TimeChoice):TimeRangeOption[]{
 const others=choices.filter(choice=>choice!==current),used=new Set(others.filter(choice=>choice.rangeIndex>=0).map(choice=>timePeriod(choice.start)))
 const options:TimeRangeOption[]=[]
 ranges.forEach((range,rangeIndex)=>{
  const from=Math.ceil(millis(range.startAt)/minute)*minute,end=Math.floor(millis(range.endAt)/minute)*minute
  if(!Number.isFinite(from)||!Number.isFinite(end)||end<=from)return
  for(let boundary=(Math.floor((from+offset)/halfDay)+1)*halfDay-offset,start=from;start<end;start=boundary,boundary+=halfDay){
   const period=timePeriod(start)!,to=Math.min(end,boundary)
   let first=start
   while(first<to&&minutes!=null&&overlaps(first,minutes,others))first+=minute
   const fits=minutes!=null&&Number.isInteger(minutes)&&minutes>0&&first<to&&first+minutes*minute<=end
   options.push({value:`${rangeIndex}:${period}`,rangeIndex,start:first,label:`${timePeriodLabel(start)} · 可用 ${timeChoiceLabel(start,(to-start)/minute)}`,disabled:used.has(period)||!fits})
  }
 })
 return options.sort((a,b)=>a.start-b.start||a.rangeIndex-b.rangeIndex)
}

/** Full interview intervals anchored at the original free-range start, stepping by duration. */
export function timeStartOptions(ranges:TimeRange[],minutes:number|null|undefined,choices:TimeChoice[],current:TimeChoice,preserveCurrent=true):{value:number;label:string;disabled?:boolean}[]{
 const range=ranges[current.rangeIndex],period=timePeriod(current.start),selected=millis(current.start)
 if(!range||period==null)return []
 const from=Math.max(Math.ceil(millis(range.startAt)/minute)*minute,period*halfDay-offset)
 const to=Math.min(Math.floor(millis(range.endAt)/minute)*minute,(period+1)*halfDay-offset)
 const others=choices.filter(choice=>choice!==current),options:{value:number;label:string;disabled?:boolean}[]=[]
 if(minutes!=null&&Number.isInteger(minutes)&&minutes>0){
  const anchor=Math.ceil(millis(range.startAt)/minute)*minute,step=minutes*minute
  const first=anchor+Math.ceil((from-anchor)/step)*step
  for(let start=first;start<to&&start+step<=millis(range.endAt);start+=step){
   if(!overlaps(start,minutes,others))options.push({value:start,label:timeChoiceLabel(start,minutes)})
  }
 }
 // Changing duration never silently moves an already selected start.
 if(preserveCurrent&&Number.isFinite(selected)&&!options.some(option=>option.value===selected)){
  const valid=minutes!=null&&Number.isInteger(minutes)&&minutes>0&&selected>=from&&selected<to&&selected%minute===0&&selected+minutes*minute<=millis(range.endAt)&&!overlaps(selected,minutes,others)
  options.push({value:selected,label:`${timeChoiceLabel(selected,minutes)}${valid?'':'（不可用，请调整）'}`,disabled:!valid})
 }
 return options.sort((a,b)=>a.value-b.value)
}


export function timeSlotValue(choice:TimeChoice):string{return `${choice.rangeIndex}:${millis(choice.start)}`}
/** One list of actual intervals across every selectable day, retaining the agent/user order of rows. */
export function timeSlotOptions(ranges:TimeRange[],minutes:number|null|undefined,choices:TimeChoice[],current:TimeChoice):{value:string;label:string;rangeIndex:number;start:number;disabled?:boolean}[]{
 const result:{value:string;label:string;rangeIndex:number;start:number;disabled?:boolean}[]=[],seen=new Set<number>()
 const periods=timeRangeOptions(ranges,minutes,choices,current).filter(option=>!option.disabled)
 // Prefer the current range when two free ranges contain the same actual interval.
 periods.sort((a,b)=>Number(b.rangeIndex===current.rangeIndex)-Number(a.rangeIndex===current.rangeIndex))
 for(const period of periods){
  const draft={...current,rangeIndex:period.rangeIndex,start:new Date(period.start)}
  const peers=choices.map(choice=>choice===current?draft:choice)
  for(const option of timeStartOptions(ranges,minutes,peers,draft,false)){
   if(option.disabled||seen.has(option.value))continue
   seen.add(option.value)
   result.push({value:`${period.rangeIndex}:${option.value}`,label:`${timePeriodLabel(option.value)} · ${option.label}`,rangeIndex:period.rangeIndex,start:option.value})
  }
 }
 const selected=millis(current.start)
 if(Number.isFinite(selected)&&!result.some(option=>option.value===timeSlotValue(current))){
  const range=ranges[current.rangeIndex],others=choices.filter(choice=>choice!==current)
  const valid=!!range&&minutes!=null&&Number.isInteger(minutes)&&minutes>0&&selected%minute===0&&selected>=millis(range.startAt)&&selected+minutes*minute<=millis(range.endAt)&&!others.some(choice=>choice.rangeIndex>=0&&timePeriod(choice.start)===timePeriod(selected))&&!overlaps(selected,minutes,others)
  result.push({value:timeSlotValue(current),label:`${timePeriodLabel(selected)} · ${timeChoiceLabel(selected,minutes)}${valid?'':'（不可用，请调整）'}`,rangeIndex:current.rangeIndex,start:selected,disabled:!valid})
 }
 return result.sort((a,b)=>a.start-b.start)
}

/** Date/time inputs use Beijing wall time regardless of the browser timezone. */
export function customTimeValue(value:unknown):string {
 const time=value==null?NaN:millis(value)
 return Number.isFinite(time)?new Date(time+offset).toISOString().slice(0,16):''
}
export function customTimeStart(value:unknown):Date|null {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null
 const date=new Date(`${value}:00+08:00`)
 return customTimeValue(date)===value?date:null
}
