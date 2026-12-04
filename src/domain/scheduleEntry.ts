/** URL intent is untrusted. Fetch all display data and the target round from the server. */
export function scheduleEntry(query:Record<string,unknown>):{applicationRecordId:string;interviewerEmployeeId?:string}|null {
 if(query.action!=='create')return null
 const id=query.applicationRecordId,person=query.interviewerEmployeeId
 if(typeof id!=='string'||!/^\d{1,19}$/.test(id)||BigInt(id)<=0n)return null
 if(person!==undefined&&(typeof person!=='string'||!/^\d{1,19}$/.test(person)||BigInt(person)<=0n))return null
 return {applicationRecordId:id,...(person?{interviewerEmployeeId:person as string}:{})}
}
export function consumedScheduleQuery(query:Record<string,unknown>){
 const {action,applicationRecordId,interviewerEmployeeId,...rest}=query
 return rest
}
