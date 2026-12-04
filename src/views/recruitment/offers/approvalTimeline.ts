import type { Row } from '@skzz/libs-base'

export const approvalRoleLabels:Record<string,string>={hr_recruiter:'HR招聘',hr_approver:'录用审批人',hr_manager:'HR负责人',hr_general_manager:'总经理'}
export interface ApprovalStep {key:string;title:string;people:string;status:string;kind:'done'|'active'|'waiting'|'warning';time?:string;opinion?:string;target?:string}

/** Every actual visit is retained, including repeated visits after a return. */
export function approvalSteps(detail:Row):ApprovalStep[]{
 const round=detail.approval||{},status=round.status||'unsubmitted',chain:string[]=round.roleChain||[]
 const events:Row[]=(detail.approvalEvents||[]).filter((event:Row)=>String(event.metadata?.roundId)===String(round.id))
 const submitted=round.submittedAt||events.find(event=>event.operation==='submitApproval')?.foundTime
 const result:ApprovalStep[]=[{key:'initiator',title:'发起审批',people:round.initiatorName||detail.ownerName||'待提交后确定',status:submitted?'已提交':'待提交',kind:submitted?'done':'waiting',time:submitted}]
 const roles=chain.length?chain:['hr_approver','hr_manager','hr_general_manager']
 events.forEach((event,index)=>{
  const meta=event.metadata||{},operation=event.operation
  if(operation==='submitApproval')return
  const title=approvalRoleLabels[chain[Number(meta.fromNode)]]||'审批处理'
  if(['approve','returnApproval','rejectApproval'].includes(operation)){
   const returned=operation==='returnApproval',rejected=operation==='rejectApproval'
   const toInitiator=rejected||meta.toNode==null||returned&&Number(meta.fromNode)===0
   const targetRole=toInitiator?'发起人':approvalRoleLabels[chain[Number(meta.toNode)]]||'原处理节点'
   const targetName=meta.targetEmployeeName||(toInitiator?round.initiatorName:'')
   result.push({key:'event-'+(event.id||index),title,people:event.founderName||'历史处理人未记录',status:returned?'退回上一级':rejected?'驳回发起人':'已通过',kind:returned||rejected?'warning':'done',time:event.foundTime,opinion:event.reason,target:returned||rejected?'交回'+targetRole+(targetName?' · '+targetName:''):undefined})
  }else if(['invalidated','cancelled'].includes(operation)){
   result.push({key:'event-'+(event.id||index),title:operation==='invalidated'?'审批已失效':'审批已取消',people:event.founderName||'系统',status:'本轮结束',kind:'waiting',time:event.foundTime,opinion:event.reason})
  }
 })
 if(['returned','rejected'].includes(status)){
  result.push({key:'current-initiator',title:'发起人修改',people:round.assignedEmployee?.name||round.initiatorName||'本轮发起人',status:status==='rejected'?'驳回待修改':'退回待修改',kind:'active'})
 }else if(status==='pending'||status==='unsubmitted'){
  const current=Number(round.currentNode)||0
  roles.forEach((role,index)=>{
   if(status==='pending'&&index<current)return
   const active=status==='pending'&&index===current
   const members=(round.nodeMembers?.[role]||[]).map((member:Row)=>member.name).filter(Boolean).join('、')
   const assigned=active?(round.personalAssignment?round.assignedEmployee?.name:(round.members||[]).map((member:Row)=>member.name).filter(Boolean).join('、')):''
   result.push({key:(active?'current-':'future-')+role,title:approvalRoleLabels[role]||role,people:active?assigned||(round.personalAssignment?'原处理人待核查':'暂无有权审批的成员'):members||'待确定审批人',status:active?(round.personalAssignment?'退回待审批':'审批中'):status==='unsubmitted'?'待提交':'待审批',kind:active?'active':'waiting'})
  })
 }
 return result
}
