import poolSettings from '../../../hr-server/src/main/resources/dataset-settings/hr/interviewInterest.list.json'
// Synthetic transport for browser verification only. No server or real personal data.
export const buttonsByMenu:Record<string,any[]>={
 resumePool:[['search','查询'],['detail','查看简历'],['express','有意愿面试'],['withdraw','取消意愿'],['download','查看原件']],
 applicationList:[['search','查询'],['detail','详情'],['interests','查看意愿'],['arrangeInterview','安排面试']],
 appointmentList:[['search','查询'],['plan','新增面试'],['applications','选择简历'],['preview','匹配'],['offer','发送排期'],['detail','详情']],
}
for(const [menu,buttons] of Object.entries(buttonsByMenu))buttonsByMenu[menu]=buttons.map(([buttonId,label])=>({buttonId,label,event:buttonId,type:'primary',link:true,text:true}))
const rows=[{id:'100',candidateName:'合成候选人甲',title:'研发工程师',state:'waiting_interview',currentRoundNo:1,nextRoundNo:1,revision:4,interestCount:2,canSchedule:true},{id:'101',candidateName:'合成候选人乙',title:'产品经理',state:'waiting_interview',currentRoundNo:2,nextRoundNo:2,revision:1,interestCount:0,canSchedule:true},{id:'102',candidateName:'合成候选人丙',title:'研发工程师',state:'interview_scheduled',currentRoundNo:1,revision:2,interestCount:1,canSchedule:false}]
const poolRows=rows.map((row,index)=>({...row,location:'北京、上海',canExpress:true,stageLabel:['待初面安排','待二面安排','初面已预约'][index],education:index===1?'master':'bachelor',educationLabel:index===1?'硕士':'本科',schools:index===1?'合成本科大学、合成研究生大学':'合成大学',workYears:index===2?'0年':index===1?'2.5年':'5年',screenedAt:index===1?'2026-10-27T04:00:00Z':'2026-10-28T04:00:00Z'}))
poolRows.push({...poolRows[0],id:'103',candidateName:'合成储备候选人',state:'decision_pending',canExpress:false,stageLabel:'储备（待HR决定）'},{...poolRows[0],id:'104',candidateName:'合成Offer候选人',state:'offer_sent',canExpress:false,stageLabel:'Offer待回复'})
const wishes=new Set<string>(),people=[{employeeId:'21',interviewerId:'31',employeeName:'合成面试官甲',canSelect:true},{employeeId:'22',interviewerId:'32',employeeName:'合成面试官乙',canSelect:false,unavailableReason:'不参加本轮面试'}]
const snapshot=(row:any)=>({profile:{name:row.candidateName},job:{title:row.title},resumeText:'本页全部内容均为合成验证资料。\n五年产品与研发协作经验，参与内部业务系统设计和交付。\n熟悉需求分析、项目推进及跨团队沟通。'})
const columns=[{field:'candidateName',title:'候选人',width:160,visible:true},{field:'title',title:'投递职位',width:220,visible:true},{field:'state',title:'阶段',width:160,visible:true,slot:'state'},{field:'interestCount',title:'面试意愿',width:120,visible:true,slot:'interestCount'}]
export async function fixture(input:Record<string,any>){
 const output:Record<string,any>={}
 for(const [key,value] of Object.entries(input)){
  if(key==='interviewInterest.list'){
   const range=value.screenedTimeRange||[]
   const pool=poolRows.filter(row=>!row.state.startsWith('offer_')&&(!value.location||row.location.includes(value.location.trim()))&&(!value.keyword||(row.candidateName+row.title).includes(value.keyword))&&(!value.education||row.education===value.education)&&(!range[0]||Date.parse(row.screenedAt)>=Date.parse(range[0]))&&(!range[1]||Date.parse(row.screenedAt)<=Date.parse(range[1]))).map(row=>({...row,interested:wishes.has(row.id)}))
   const start=((value.page||1)-1)*(value.pageSize||20)
   output[key]={data:pool.slice(start,start+(value.pageSize||20)),pagination:{count:pool.length},config:{columns:poolSettings.columns,conditionFormConfig:poolSettings['condition-form'],button:{btns:buttonsByMenu.resumePool.filter(b=>['detail','express','withdraw'].includes(b.buttonId)).map(btn=>({btn}))}}}
  } else if(key==='interviewInterest.detail'){const row=poolRows.find(row=>row.id===value.id)!;output[key]={data:{id:row.id,screeningEventId:'90',state:row.state,stageLabel:row.stageLabel,canExpress:row.canExpress,interested:wishes.has(row.id),snapshot:snapshot(row)}}}
  else if(key==='interviewInterest.express'||key==='interviewInterest.withdraw'){if(key.endsWith('express')){if(!poolRows.find(row=>row.id===value.id)?.canExpress)throw Error('当前阶段暂停新增面试意愿');wishes.add(value.id);}else wishes.delete(value.id);output[key]={data:{interested:wishes.has(value.id)}}}
  else if(key==='recruitment.applications')output[key]={data:rows,pagination:{count:rows.length},config:{columns,button:{btns:buttonsByMenu.applicationList.filter(b=>b.buttonId!=='search').map(btn=>({btn}))}}}
  else if(key==='recruitment.appointments')output[key]={data:[],pagination:{count:0},config:{columns:columns.filter(c=>c.field!=='interestCount'),button:{btns:[]}}}
  else if(key==='recruitment.options')output[key]={data:{jobs:[],candidateIdentityProvider:'sms'}}
  else if(key==='offline.list')output[key]={data:[],pagination:{count:0}}
  else if(key==='recruitment.detail'){const row=rows.find(row=>row.id===value.id)!;output[key]={data:{...row,snapshot:snapshot(row),interestPeople:row.interestCount?people.slice(0,row.interestCount):[],events:[],ai:[],interviewRecords:[]}}}
  else if(key==='interviewInterest.people')output[key]={data:value.id==='101'?[]:people}
  else if(key==='interviewInterest.prepare')output[key]={data:{id:value.id,people:value.id==='101'?[]:people}}
  else if(key==='schedule.entryContext'){const row=rows.find(row=>row.id===value.applicationRecordId)!;if(!row.canSchedule)throw Error('该投递已安排面试');output[key]={data:{...row,interestPeople:row.interestCount?people.slice(0,row.interestCount):[],ignoreInterests:!value.interviewerEmployeeId,...(value.interviewerEmployeeId?{interviewerId:'31',employeeName:'合成面试官甲'}:{})}}}
  else if(key==='schedule.preview')output[key]={data:{applicationRevision:4,from:value.from,to:value.to,total:1,profiles:[{id:'31',employeeName:'合成面试官甲',revision:1,availableCount:1},{id:'32',employeeName:'合成面试官乙',revision:1,availableCount:1}],recommendedInterviewerId:'31',slots:[{startAt:value.from,endAt:value.to}]}}
  else if(key==='schedule.applications')output[key]={data:{rows:rows.filter(row=>row.canSchedule).map(row=>({...row,interestPeople:row.interestCount?people.slice(0,row.interestCount):[]})),total:2}}
  else if(key==='schedule.offer')output[key]={data:{id:'999',state:'awaiting_interviewer'}}
  else output[key]={data:[]}
 }
 return output
}
