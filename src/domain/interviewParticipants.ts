export type ParticipantSummary = {expectedCount?:number;submittedCount?:number;state?:string;score?:number|null}
export function participantScore(value:unknown,completed=false):string {
  return value==null?(completed?'未评分':'待汇总'):`${(Number(value)/10).toFixed(1)} / 10分`
}
export function participantProgress(summary:ParticipantSummary):string {
  return `已提交 ${summary.submittedCount??0}/${summary.expectedCount??0}`
}
export const participantStates:Record<string,string>={pending:'待确认',accepted:'已接受',declined:'已拒绝',withdrawn:'已撤回',expired:'邀请已失效',active:'已确认',transferred:'已转交',collecting:'评价中',awaiting_conclusion:'结论待HR确认',published:'评价已汇总'}
