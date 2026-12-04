import type {Row} from '@skzz/libs-base'

export const evaluationFactors=[
  {key:'communication',label:'沟通表达能力'},
  {key:'personality',label:'性格特点'},
  {key:'professionalSkills',label:'所具备的专业知识及工作技能掌握情况'},
  {key:'jobMatch',label:'与招聘职位要求的匹配度'},
  {key:'learningAbility',label:'自主学习能力情况'}
]
export const evaluationRecommendations=[{value:'hire',label:'建议录用'},{value:'next_round',label:'安排再次面试'},{value:'reserve',label:'储备'},{value:'reject',label:'不予录用'}]
export const evaluationLevelGroups=['T','M','S'].map(prefix=>({label:`${prefix}序列`,levels:Array.from({length:6},(_,index)=>`${prefix}${index+1}`)}))
export const evaluationLevels=evaluationLevelGroups.flatMap(group=>group.levels)
export const evaluationSalaryPeriods=[{value:'monthly',label:'月薪'},{value:'yearly',label:'年薪'}]
export function evaluationSalaryText(details:Row):string {
  const period=evaluationSalaryPeriods.find(option=>option.value===details.suggestedSalaryPeriod)
  return details.suggestedSalaryAmount!=null&&period?`${details.suggestedSalaryAmount}元/${period.value==='monthly'?'月':'年'}`:details.suggestedSalary||''
}
function explicitText(...values:unknown[]):string {
  const value=values.find(value=>typeof value==='string'&&value.trim()!==''||typeof value==='number'&&Number.isFinite(value))
  return value==null?'':String(value)
}
export function parseEvaluationDetails(value:unknown):Row {
  if(typeof value==='string'){try{return JSON.parse(value)||{}}catch{return {}}}
  return value&&typeof value==='object'?{...value}:{}
}
export function evaluationForm(context:Row={},stored:Row={}):Row {
  const profile=context.profile||context.snapshot?.profile||{},base=(context.resumeData||context.snapshot?.resumeData)?.baseInfo||{}
  const details=parseEvaluationDetails(stored.evaluationDetails)
  if(stored.state==='submitted'&&!details.version)return {score:stored.score==null?null:Number(stored.score)/10,recommendation:stored.recommendation||'',content:stored.content||''}
  return {ccEmployeeIds:stored.ccEmployeeIds||details.ccEmployeeIds||[],score:stored.score==null?null:Number(stored.score)/10,recommendation:stored.recommendation==='pass'?'hire':stored.recommendation||'',content:stored.content||'',evaluationDetails:{version:1,candidateName:explicitText(profile.name,base.name),gender:explicitText(profile.gender,base.gender,base.sex),age:explicitText(base.age),jobTitle:explicitText(context.job?.title,context.snapshot?.job?.title),workYears:explicitText(base.workYears,base.experienceYears,base.yearsOfExperience),jobResponsibilities:'',evaluatorName:context.evaluatorName||'',evaluatorTitle:'',interviewTime:context.startAt||'',suggestedLevel:'',suggestedSalary:'',suggestedSalaryAmount:null,suggestedSalaryPeriod:'',...Object.fromEntries(evaluationFactors.map(factor=>[factor.key,''])),...details}}
}
export function evaluationError(form:Row,submit=true):string {
  if(submit&&(form.score==null||typeof form.score==='string'&&!form.score.trim()))return '请填写评分'
  const level=String(form.evaluationDetails?.suggestedLevel||'').trim()
  if(level&&!evaluationLevels.includes(level))return '建议职级请选择T1–T6、M1–M6或S1–S6'
  const amount=form.evaluationDetails?.suggestedSalaryAmount,period=form.evaluationDetails?.suggestedSalaryPeriod||''
  if(period&&!evaluationSalaryPeriods.some(option=>option.value===period))return '建议薪资单位请选择月薪或年薪'
  if(amount!=null&&(!Number.isFinite(Number(amount))||Number(amount)<=0||Number(amount)>999999999.99||Math.abs(Number(amount)*100-Math.round(Number(amount)*100))>0.0001))return '建议薪资金额须大于0且不超过999999999.99元，最多2位小数'
  if(submit&&amount!=null&&!period)return '请选择建议薪资的月薪或年薪单位'
  if(submit&&amount==null&&period)return '请填写建议薪资金额，或清空薪资单位'
  if(form.score!=null&&(!Number.isFinite(Number(form.score))||Number(form.score)<0||Number(form.score)>10||Math.abs(Number(form.score)*10-Math.round(Number(form.score)*10))>1e-8))return '评分须为0–10分，最多1位小数'
  if((submit||form.recommendation)&&!evaluationRecommendations.some(option=>option.value===form.recommendation))return '请选择评价结果'
  if(submit){
    if(!String(form.evaluationDetails?.jobResponsibilities||'').trim())return '请填写入职后的岗位职责'
    for(const factor of evaluationFactors)if(!String(form.evaluationDetails?.[factor.key]||'').trim())return `请填写${factor.label}评价`
    if(!String(form.content||'').trim())return '请填写综合评语'
  }
  return ''
}
