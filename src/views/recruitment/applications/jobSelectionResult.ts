export function requireAppliedJobSelection(value:unknown,jobId:string|number){
 const result=value as {ok?:unknown;selection?:{state?:unknown;jobId?:unknown;screenExecutionId?:unknown;applicationRevision?:unknown}}|null|undefined
 const selection=result?.selection
 if(result?.ok!==true||selection?.state!=='applied'||String(selection.jobId)!==String(jobId)||!/^\d+$/.test(String(selection.screenExecutionId))||!Number.isInteger(selection.applicationRevision)||Number(selection.applicationRevision)<1){
  throw new Error('未能确认岗位选择结果，请刷新投递核对岗位和初筛状态。')
 }
 return selection
}
