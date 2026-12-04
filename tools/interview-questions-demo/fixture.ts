// Synthetic local UI verification only. No business server or real applicant data.
let batch=1
const make=(id:string,text:string)=>({id,job:{id:'job-1',title:'后端开发工程师',versionId:'version-1'},text,reference:'先结合项目背景明确目标，再用具体数据说明方案、权衡和验证结果。参考要点：执行计划、联合索引、锁等待、慢查询日志，以及上线后的指标对比。',dimension:'professional',difficulty:'medium',seconds:180})
const initial=[make('a','请结合简历中的订单系统项目，说明你如何定位并解决慢查询问题。'),make('b','当接口出现偶发超时，你会如何区分数据库、网络与应用线程池问题？')]
let work:any={draftId:'draft-1',workspaceId:'workspace-1',revision:0,draftRevision:1,editable:true,durationMinutes:30,roundNo:2,profile:{name:'合成候选人'},job:{id:'job-1',title:'后端开发工程师'},questions:[],data:{config:{count:2,difficulty:'medium',requirements:'重点核实SQL性能优化、并发处理和真实项目贡献。'},candidates:initial,basket:[]},progress:{state:'idle'}}
let bank:any[]=[{...make('bank-1','如何设计接口幂等并处理并发重复请求？'),founderName:'合成面试官',foundTime:'2026-10-28T04:00:00Z'}, {...make('bank-2','请介绍一次跨团队协作中发生的分歧及解决过程。'),job:{id:'job-2',title:'产品经理（历史职位）'},dimension:'communication',difficulty:'easy',founderName:'合成面试官',foundTime:'2026-10-27T04:00:00Z'}]
export const buttons={interviewTaskList:[{buttonId:'questions',label:'面试题目'}],interviewQuestionBank:[{buttonId:'search',label:'查询'},{buttonId:'detail',label:'查看详情',link:true,text:true}]}
export async function fixture(input:any){const out:any={};for(const [key,value] of Object.entries(input)){const p:any=JSON.parse(JSON.stringify(value))
 if(key==='interviewQuestion.workspace')out[key]={data:structuredClone(work)}
 else if(key==='interviewQuestion.saveDraft'){work={...work,draftRevision:work.draftRevision+1,data:JSON.parse(JSON.stringify(p.data))};out[key]={data:structuredClone(work)}}
 else if(key==='interviewQuestion.generate'){batch++;work={...work,draftRevision:work.draftRevision+1,progress:{state:'running',callId:'call-'+batch},data:{...work.data,config:p.config}};out[key]={data:work.progress}}
 else if(key==='interviewQuestion.status'){if(work.progress.state==='running')work={...work,draftRevision:work.draftRevision+1,data:{...work.data,candidates:Array.from({length:work.data.config.count},(_,i)=>make('batch-'+batch+'-'+i,'第'+batch+'批：'+initial[i%2].text))},progress:{...work.progress,state:'succeeded'}};out[key]={data:work.progress}}
 else if(key==='interviewQuestion.confirm'){const questions=p.selectedIds.map((id:string)=>work.data.basket.find((q:any)=>q.id===id));work={...work,revision:work.revision+1,questions};bank=[...questions.map((q:any)=>({...q,founderName:'当前合成面试官',foundTime:new Date().toISOString()})),...bank];out[key]={data:{confirmed:true,revision:work.revision,questions}}}
 else if(key==='interviewQuestionBank.jobs')out[key]={data:[{value:'job-1',label:'后端开发工程师'},{value:'job-2',label:'产品经理（历史职位）'}]}
 else if(key==='interviewQuestionBank.list'){const rows=bank.filter(q=>(!p.jobId||q.job.id===p.jobId)&&(!p.difficulty||q.difficulty===p.difficulty)&&(!p.dimension||q.dimension===p.dimension)&&(!p.keyword||(q.text+q.reference).includes(p.keyword)));out[key]={data:{rows,total:rows.length}}}
 else if(key==='interviewQuestionBank.detail')out[key]={data:bank.find(q=>q.id===p.id)}
 else throw Error('合成预览未实现的操作：'+key)
 }return out}
const originalFetch=window.fetch.bind(window)
window.fetch=(input,init)=>{if(String(input).endsWith('/agent-calls/stream')){const enc=new TextEncoder(),call={id:work.progress.callId,state:'succeeded',kind:'questions',sourceType:'interview_questions',versionNo:1,modelName:'合成验证模型',foundTime:'2026-10-28T06:00:00Z',streamEvents:[{sequence:1,type:'content',text:JSON.stringify({questions:initial},null,2)}]};return Promise.resolve(new Response(new ReadableStream({start(controller){for(const event of [{type:'feed',ids:[call.id],statusText:'面试出题 · 合成流式预览'},{type:'call',call,reset:true},{type:'done'}])controller.enqueue(enc.encode('data: '+JSON.stringify(event)+'\n\n'));controller.close()}}),{headers:{'Content-Type':'text/event-stream'}}))}return originalFetch(input,init)}
