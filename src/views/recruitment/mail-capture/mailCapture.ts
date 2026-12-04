export const captureLabels: Record<string,string> = {
  pending:'待处理',running:'处理中',retry_wait:'等待重试',skipped:'已略过',needs_review:'待人工核对',needs_supplement:'待补充附件',blocked:'待配置',failed:'失败',unknown:'结果待核查',captured:'待转入收录',transferring:'转入中',partial:'部分完成',transferred:'已转入收录',source_missing:'原邮件不可用',resume:'简历邮件',non_resume:'非简历邮件',uncertain:'不确定',saved:'已保存',excluded:'已排除',duplicate:'重复简历',candidate:'候选附件',ready:'就绪',tested:'连接已测试',untested:'未测试',disabled:'已停用',resync_required:'需重建起点',CREDENTIAL_UNAVAILABLE:'邮箱凭据不可用',AUTHENTICATION_FAILED:'邮箱认证失败',OWNER_UNAVAILABLE:'负责人权限失效',MAIL_CONNECTION_FAILED:'连接失败',CONNECTION_CHANGED:'连接状态已变化',
}
export type CapturePart = {id:string;available:boolean;fileName:string;group:string}
export function intakeGroups(parts: CapturePart[], jobs: Record<string,string>) {
  const grouped = new Map<string,string[]>()
  const excludedPartIds: string[]=[]
  for(const part of parts){
    if(!part.available||!part.group){excludedPartIds.push(String(part.id));continue}
    if(!/^[1-9]\d?$/.test(part.group)||Number(part.group)>30)throw new Error('分组编号应为1到30')
    const list=grouped.get(part.group)||[];list.push(String(part.id));grouped.set(part.group,list)
  }
  const groups=Array.from(grouped,([key,partIds])=>({jobId:jobs[key]||'',partIds}))
  if(!groups.length||groups.some(group=>!group.jobId))throw new Error('请为每份简历选择应聘岗位')
  return {groups,excludedPartIds}
}

export function mailTime(value:unknown):string {
  if(!value)return '—'
  const text=String(value).replace(' ','T')
  const date=new Date(/[zZ]|[+-]\d\d:\d\d$/.test(text)?text:text+'Z')
  return Number.isNaN(date.getTime())?String(value):new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',dateStyle:'medium',timeStyle:'short'}).format(date)
}


/** Keep the existing list contract; the keyword is transported as subject. */
export function captureSearchParams(condition: Record<string,unknown>) {
  const range=condition.captureTimeRange
  const complete=Array.isArray(range)&&range.length===2&&range.every(value=>typeof value==='string'&&value.trim())
  return {
    subject: typeof condition.subject==='string'?condition.subject.trim():'',
    state: typeof condition.state==='string'?condition.state:'',
    ...(complete?{fromAt:range[0],toAt:range[1]}:{}),
  }
}
