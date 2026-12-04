import {computed,onMounted,onBeforeUnmount,onActivated,onDeactivated,ref} from 'vue'
type Row=Record<string,any>
export const digestLabels:Record<string,string>={queued:'排队中',collecting:'采集中',generating:'总结中',ready:'待发送',published:'已发布',blocked:'待配置',failed:'失败',expired:'已过期',pending:'待发送',running:'发送中',accepted:'已受理',succeeded:'已完成',partial_failed:'部分失败',unknown:'结果未知',cancelled:'已取消',daily:'每日定时',manual:'手动采集',models:'模型与能力进展',agents:'智能体与开发工具',opensource:'开源模型与项目',research:'论文与研究方法',industry:'产业落地与基础设施'}
export function digestTime(value:unknown){return value?new Date(String(value)).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai'}):'—'}
const categorySignature=(categories:Row[])=>JSON.stringify(categories.map(category=>[category.code,Number(category.count),String(category.prompt||'').trim()]))
export function useAiDigest(request:(action:string,input:Row)=>Promise<any>){
  const data=ref<Row>({}),rows=ref<Row[]>([]),condition=ref<Row>({}),page=ref({page:1,pageSize:20}),busy=ref(false),error=ref('')
  const settingsOpen=ref(false),settingsBusy=ref(false),settingsError=ref(''),settingsLoaded=ref(false),message=ref(''),form=ref<Row>({categories:[],recipientIds:[]}),people=ref<Row[]>([]),peopleBusy=ref(false)
  const draft=ref<Row>(),progressError=ref(''),autoRefresh=ref(true)
  const total=computed(()=>Number(data.value.pageInfo?.count||0)),quantity=computed(()=>form.value.categories.reduce((sum:number,c:Row)=>sum+Number(c.count||0),0))
  const collecting=computed(()=>['queued','collecting','generating'].includes(draft.value?.state))
  const canSend=computed(()=>form.value.wecomEnabled===true&&draft.value?.state==='ready'&&categorySignature(form.value.categories)===categorySignature(draft.value.categories||[])&&form.value.recipientIds.length>0)
  let listVersion=0,peopleVersion=0,draftVersion=0,active=true,timer:ReturnType<typeof setInterval>|undefined,progressTimer:ReturnType<typeof setInterval>|undefined,progressBusy=false,collectKey='',collectSignature=''
  async function load(reset=false,append=false){if(reset)page.value.page=1;const version=++listVersion;busy.value=true;error.value=''
    try{const result=await request('list',{...condition.value,...page.value,requireConfig:!data.value.columns});if(version!==listVersion)return;data.value={...data.value,...result,columns:result.columns??data.value.columns,conditionFormConfig:result.conditionFormConfig??data.value.conditionFormConfig};rows.value=append?[...rows.value,...(result.datas||[])]:result.datas||[]}
    catch(cause){if(version===listVersion)error.value=cause instanceof Error?cause.message:'快递列表读取失败'}finally{if(version===listVersion)busy.value=false}}
  async function searchPeople(keyword=''){const version=++peopleVersion;peopleBusy.value=true
    try{const result=await request('recipients',{keyword});if(version!==peopleVersion)return;const selected=people.value.filter(p=>form.value.recipientIds.includes(String(p.value)));people.value=[...new Map([...selected,...result].map(p=>[String(p.value),{...p,value:String(p.value)}])).values()]}
    catch(cause){if(version===peopleVersion)settingsError.value=cause instanceof Error?cause.message:'接收人读取失败'}finally{if(version===peopleVersion)peopleBusy.value=false}}
  function assign(result:Row){form.value={...result,recipientIds:(result.recipientIds||[]).map(String)};people.value=(result.recipients||[]).map((p:Row)=>({...p,value:String(p.value)}));settingsLoaded.value=true}
  async function refreshDraft(){
    const id=draft.value?.id,version=draftVersion
    if(!id||progressBusy)return
    progressBusy=true
    try{const result=await request('progress',{id:String(id)});if(version===draftVersion&&String(draft.value?.id)===String(id)){draft.value=result;progressError.value=''}}
    catch(cause){if(version===draftVersion)progressError.value=cause instanceof Error?cause.message:'进度读取失败，稍后自动重试'}finally{progressBusy=false}
  }
  async function openSettings(){settingsOpen.value=true;settingsLoaded.value=false;settingsBusy.value=true;settingsError.value='';message.value=''
    try{const result=await request('settings',{});assign(result);if(result.pendingDigestId){draftVersion++;draft.value={id:String(result.pendingDigestId),state:'queued'};await refreshDraft()}await searchPeople()}
    catch(cause){settingsError.value=cause instanceof Error?cause.message:'设置读取失败'}finally{settingsBusy.value=false}}
  function payload(requireRecipients=true){if(!Number.isInteger(quantity.value)||quantity.value<1||quantity.value>30)throw Error('每期总数须为1到30条');if(requireRecipients&&!form.value.recipientIds.length)throw Error('请选择接收人');return {categories:form.value.categories,recipientIds:form.value.recipientIds}}
  async function save(){if(settingsBusy.value||!settingsLoaded.value)return;settingsBusy.value=true;settingsError.value='';message.value=''
    try{assign(await request('saveSettings',{...payload(),expectedRevision:form.value.revision}));message.value='设置已保存，将用于每日定时发送'}catch(cause){settingsError.value=cause instanceof Error?cause.message:'设置保存失败'}finally{settingsBusy.value=false}}
  async function collect(){
    if(settingsBusy.value||!settingsLoaded.value||collecting.value)return
    settingsBusy.value=true;settingsError.value='';message.value=''
    try{const input=payload(false),signature=JSON.stringify(input);if(!collectKey||collectSignature!==signature){collectKey=crypto.randomUUID();collectSignature=signature}
      const result=await request('collect',{...input,requestKey:collectKey});collectKey='';draftVersion++;draft.value=result;await refreshDraft();message.value='正在采集并总结，请查看实时过程';await load(true)
    }catch(cause){settingsError.value=cause instanceof Error?cause.message:'采集任务提交失败'}finally{settingsBusy.value=false}
  }
  async function send(){
    if(settingsBusy.value||!settingsLoaded.value||!canSend.value)return
    settingsBusy.value=true;settingsError.value='';message.value=''
    try{const result=await request('sendNow',{id:String(draft.value!.id),recipientIds:form.value.recipientIds});draft.value={...draft.value,...result};message.value='已提交发送，可在列表查看发送进度';await load(true);return result}
    catch(cause){settingsError.value=cause instanceof Error?cause.message:'发送任务提交失败'}finally{settingsBusy.value=false}
  }
  function reset(){condition.value={};void load(true)}
  async function more(){if(busy.value||rows.value.length>=total.value)return;page.value.page++;await load(false,true)}
  onMounted(()=>{void load();timer=setInterval(()=>{if(active&&autoRefresh.value&&!busy.value&&rows.value.some(row=>['queued','collecting','generating'].includes(row.state)||['pending','running'].includes(row.dispatchState)))void load()},10000);progressTimer=setInterval(()=>{if(active&&settingsOpen.value&&collecting.value)void refreshDraft()},2000)})
  onActivated(()=>{active=true});onDeactivated(()=>{active=false});onBeforeUnmount(()=>{active=false;listVersion++;peopleVersion++;draftVersion++;clearInterval(timer);clearInterval(progressTimer)})
  return {data,rows,condition,page,busy,error,total,load,reset,more,settingsOpen,settingsBusy,settingsError,settingsLoaded,message,form,people,peopleBusy,quantity,openSettings,searchPeople,save,collect,send,draft,collecting,canSend,progressError,refreshDraft,autoRefresh}
}
