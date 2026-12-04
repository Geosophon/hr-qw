import jobs from '../../../hr-server/src/main/resources/dataset-settings/hr/job.list.json'
import people from '../../../hr-server/src/main/resources/dataset-settings/hr/interviewer.list.json'
export const buttonsByMenu:Record<string,any[]> = {
  jobList: [['search','查询'],['detail','详情'],['configureInterviewers','配置面试官'],['publish','发布'],['close','撤销'],['save','保存']],
  interviewerList: [['search','查询'],['modify','编辑'],['detail','详情'],['save','保存']],
  myAvailability: [['search','查询'],['save','保存']],
}
for (const [menu,buttons] of Object.entries(buttonsByMenu)) buttonsByMenu[menu] = buttons.map(([buttonId,label]) => ({buttonId,label,event:buttonId,type:'primary',link:true,text:true}))
const positions:any[] = ['published','closed','draft'].map((status,index) => ({id:String(100+index),title:['Java 后端工程师','算法工程师','产品经理'][index],jobCode:'DEMO_00'+index,status,categoryId:index===2?'2':'1',categoryName:index===2?'产品':'研发',departmentName:'合成研发部',location:'合成地点',revision:1,interviewerRevision:1,versionNo:1,firstInterviewMode:'human',interviewDurationMinutes:30}))
const profiles:any[] = [{id:'31',employeeId:'21',employeeName:'合成面试官甲',enabled:true,includedRounds:[1,2],excludedRounds:[],jobIds:['100'],weeklyLimit:3,revision:1,windows:[],exceptions:[]},{id:'32',employeeId:'22',employeeName:'合成面试官乙',enabled:true,includedRounds:[],excludedRounds:[1],jobIds:['100','101'],weeklyLimit:5,revision:1,windows:[],exceptions:[]},{id:'33',employeeId:'23',employeeName:'合成停用面试官',enabled:false,includedRounds:[],excludedRounds:[],jobIds:[],weeklyLimit:3,revision:1,windows:[],exceptions:[]}]
const options = () => positions.map(job => ({...job,value:job.id,label:job.title+'（'+job.jobCode+'）'}))
export async function fixture(input:Record<string,any>) {
  const out:Record<string,any> = {}
  for (const [key,value] of Object.entries(input)) {
    if (key==='job.list') out[key]={data:positions.map(job=>({...job,interviewerCount:profiles.filter(person=>person.jobIds.includes(job.id)).length})),pagination:{count:3},config:{columns:jobs.columns,conditionFormConfig:jobs['condition-form'],formConfig:jobs.form,ruleConfig:jobs.rules,button:{btns:buttonsByMenu.jobList.filter(b=>['detail','configureInterviewers','publish','close'].includes(b.buttonId)).map(btn=>({btn}))}}}
    else if (key==='job.interviewers') {const job=positions.find(job=>job.id===value.id);out[key]={data:{...job,interviewerIds:profiles.filter(person=>person.jobIds.includes(job.id)).map(person=>person.id),options:profiles.map(person=>({...person,value:person.id,label:person.employeeName,disabled:!person.enabled}))}}}
    else if (key==='job.saveInterviewers') {for(const person of profiles)person.jobIds=value.interviewerIds.includes(person.id)?[...new Set([...person.jobIds,value.id])]:person.jobIds.filter((id:string)=>id!==value.id);positions.find(job=>job.id===value.id).interviewerRevision++;out[key]={data:{ok:true}}}
    else if (key==='job.publish'||key==='job.close') {const job=positions.find(job=>job.id===value.id);job.status=key==='job.publish'?'published':'closed';job.revision++;out[key]={data:{...job}}}
    else if (key==='job.detail') out[key]={data:{...positions.find(job=>job.id===value.id)}}
    else if (key==='interviewer.list') out[key]={data:profiles.map(person=>({...person,jobNames:positions.filter(job=>person.jobIds.includes(job.id)).map(job=>job.title).join('、')})),pagination:{count:3},config:{columns:people.columns,conditionFormConfig:people['condition-form'],formConfig:people.form,ruleConfig:people.rules,button:{btns:buttonsByMenu.interviewerList.filter(b=>b.buttonId==='modify').map(btn=>({btn}))}}}
    else if (key==='interviewer.options') out[key]={data:{jobs:options(),employees:profiles.map(person=>({value:person.employeeId,label:person.employeeName})),eligibleEmployeeIds:['21','22']}}
    else if (key==='interviewer.detail'||key==='interviewer.mine') out[key]={data:structuredClone({...profiles.find(person=>person.id===(value.id||'31')),jobs:options(),configured:true})}
    else if (key==='interviewer.save'||key==='interviewer.saveMine') {const person=profiles.find(person=>person.id===(value.id||'31'));Object.assign(person,value);person.revision++;out[key]={data:{...person}}}
    else out[key]={data:[]}
  }
  return out
}
