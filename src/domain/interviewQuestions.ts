import {computed,onBeforeUnmount,onMounted,ref} from 'vue'
export type Question=Record<string,any>
export const difficultyLabels:Record<string,string>={easy:'简单',medium:'中等',hard:'困难',mixed:'综合'}
export const dimensionLabels:Record<string,string>={professional:'专业能力',practice:'实践经验',problemSolving:'解决问题',communication:'沟通表达'}
export function questionMinutes(seconds:unknown):number{return Math.round(Number(seconds||0)/60*100)/100}
export function cloneQuestions<T>(value:T):T{return JSON.parse(JSON.stringify(value))}
export function selectedQuestions(basket:Question[],ids:string[]){return ids.map(id=>basket.find(q=>String(q.id)===id)).filter(Boolean) as Question[]}
export function moveQuestion(basket:Question[],index:number,offset:number){const target=index+offset;if(target<0||target>=basket.length)return;[basket[index],basket[target]]=[basket[target],basket[index]]}
/** App-owned transport is injected so PC and mobile can use their native SDK wrappers. */
export function useInterviewQuestions(request:(action:string,extra?:Question)=>Promise<Question>){
 const work=ref<Question>(),config=ref<Question>({count:8,difficulty:'medium',requirements:''}),candidates=ref<Question[]>([]),basket=ref<Question[]>([]),selected=ref<string[]>([])
 const busy=ref(false),state=ref('idle'),callId=ref(''),error=ref(''),dirty=ref(false),basketOpen=ref(false),notice=ref('')
 const active=computed(()=>['queued','running','result_ready'].includes(state.value)),editable=computed(()=>!!work.value?.editable&&!busy.value&&!active.value)
 const final=computed(()=>selectedQuestions(basket.value,selected.value)),seconds=computed(()=>final.value.reduce((sum,q)=>sum+Number(q.seconds||0),0))
 let timer:ReturnType<typeof setTimeout>|undefined,disposed=false,confirmAttempt:{signature:string;key:string}|undefined
 function setMinutes(q:Question,value:unknown){q.seconds=Math.round(Number(value)*60);edit()}
 function edit(){dirty.value=true;notice.value=''}
 function stop(){if(timer)clearTimeout(timer);timer=undefined}
 function schedule(){stop();if(active.value&&!disposed)timer=setTimeout(()=>refresh(),1500)}
 function adopt(data:Question){
  const previousIds=new Set(basket.value.map(q=>String(q.id))),previousSelected=new Set(selected.value)
  work.value=data;config.value=cloneQuestions(data.data?.config||config.value);candidates.value=cloneQuestions(data.data?.candidates||[]);basket.value=cloneQuestions(data.data?.basket||[])
  selected.value=basket.value.map(q=>String(q.id)).filter(id=>!previousIds.has(id)||previousSelected.has(id));state.value=data.progress?.state||'idle';callId.value=String(data.progress?.callId||'');dirty.value=false
  if(!['idle','succeeded','queued','running','result_ready'].includes(state.value))error.value=data.progress?.errorMessage||'本次出题未完成，请检查生成过程后重试'
  schedule()
 }
 async function load(){busy.value=true;error.value='';try{const data=await request('workspace');if(!disposed)adopt(data)}catch(e){if(!disposed)error.value=e instanceof Error?e.message:'备题资料读取失败'}finally{busy.value=false}}
 async function save(){
  if(!work.value||!dirty.value)return true
  const data=await request('saveDraft',{expectedDraftRevision:work.value.draftRevision,data:{config:config.value,candidates:candidates.value,basket:basket.value}})
  if(disposed)return false
  // Preserve final checkboxes and client selection order while updating server versions.
  const selection=[...selected.value];adopt(data);selected.value=selection.filter(id=>basket.value.some(q=>String(q.id)===id));return true
 }
 async function saveDraft(){if(!editable.value)return;busy.value=true;error.value='';try{await save();notice.value='备题草稿已保存'}catch(e){error.value=e instanceof Error?e.message:'草稿保存失败'}finally{busy.value=false}}
 async function refresh(){
  stop();if(disposed||!callId.value)return
  try{const progress=await request('status',{callId:callId.value});if(disposed)return;state.value=progress.state
   if(active.value)schedule()
   else{const data=await request('workspace');if(!disposed){adopt(data);if(progress.state==='succeeded')notice.value='本批题目已生成，可修改后选用'}}
  }catch(e){if(!disposed)error.value=e instanceof Error?e.message:'状态读取失败，请刷新状态'}
 }
 async function generate(){
  if(!editable.value)return;busy.value=true;error.value='';notice.value='';stop()
  try{await save();const progress=await request('generate',{expectedDraftRevision:work.value!.draftRevision,requestKey:crypto.randomUUID(),config:config.value});if(disposed)return
   state.value=progress.state;callId.value=String(progress.callId||'');const data=await request('workspace');if(!disposed)adopt(data)
  }catch(e){if(!disposed){error.value=e instanceof Error?e.message:'出题提交失败';try{const data=await request('workspace');if(!disposed&&!dirty.value)adopt(data)}catch{/* Keep editable draft and the original submission error for retry. */}}}
  finally{busy.value=false}
 }
 function chosen(q:Question){return basket.value.some(item=>String(item.id)===String(q.id))}
 function choose(q:Question){if(!editable.value)return;if(chosen(q)){remove(String(q.id));return}if(basket.value.length>=100){error.value='题目篮最多100题，请先移除部分题目';return}
  basket.value.push(cloneQuestions(q));selected.value.push(String(q.id));edit()
 }
 function remove(id:string){if(!editable.value)return;basket.value=basket.value.filter(q=>String(q.id)!==id);selected.value=selected.value.filter(key=>key!==id);edit()}
 function move(index:number,offset:number){if(!editable.value)return;moveQuestion(basket.value,index,offset);selected.value=basket.value.filter(q=>selected.value.includes(String(q.id))).map(q=>String(q.id));edit()}
 async function confirm(){
  if(!editable.value)return
  if(!final.value.length){error.value='请在题目篮中至少勾选一道题';return}
  if(final.value.length>30||seconds.value>Number(work.value?.durationMinutes)*60){error.value='最终题数最多30题，总用时不能超过本场时长';return}
  busy.value=true;error.value='';notice.value=''
  try{await save();const ids=basket.value.filter(q=>selected.value.includes(String(q.id))).map(q=>String(q.id));const signature=JSON.stringify([work.value!.draftRevision,ids])
   if(confirmAttempt?.signature!==signature)confirmAttempt={signature,key:crypto.randomUUID()}
   const result=await request('confirm',{requestKey:confirmAttempt.key,expectedRevision:work.value!.revision,expectedDraftRevision:work.value!.draftRevision,selectedIds:ids})
   if(!disposed){
    work.value={...work.value,revision:result.revision,questions:result.questions};basketOpen.value=false;confirmAttempt=undefined
    // Retire this batch only after confirmation succeeds; persist via the existing personal draft.
    if(candidates.value.length){candidates.value=[];dirty.value=true
     try{await save()}catch{if(!disposed)error.value='面试题目已确认，但候选题收起状态未保存，请点击“保存草稿”重试'}
    }
    if(!disposed)notice.value='本场面试题目已确认，并已收入公司面试题库'
   }
  }catch(e){if(!disposed)error.value=e instanceof Error?e.message:'题单确认失败，已保留题目篮，可重试'}finally{busy.value=false}
 }
 function unload(event:BeforeUnloadEvent){if(dirty.value){event.preventDefault();event.returnValue=''}}
 onMounted(()=>{if(typeof window!=='undefined')window.addEventListener('beforeunload',unload);void load()})
 onBeforeUnmount(()=>{disposed=true;stop();if(typeof window!=='undefined')window.removeEventListener('beforeunload',unload)})
 return {work,config,candidates,basket,selected,busy,state,callId,error,dirty,basketOpen,notice,active,editable,final,seconds,setMinutes,edit,load,saveDraft,refresh,generate,chosen,choose,remove,move,confirm}
}
