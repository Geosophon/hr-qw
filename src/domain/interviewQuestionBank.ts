import {onMounted,ref} from 'vue'
type Row=Record<string,any>
export function useInterviewQuestionBank(request:(action:string,input:Row)=>Promise<any>){
 const rows=ref<Row[]>([]),total=ref(0),jobs=ref<Row[]>([]),condition=ref<Row>({}),page=ref({page:1,pageSize:20}),busy=ref(false),error=ref(''),jobError=ref(''),record=ref<Row>(),detailOpen=ref(false),detailBusy=ref(false)
 let generation=0,detailGeneration=0
 async function load(reset=false,append=false){if(reset)page.value.page=1;const token=++generation;busy.value=true;error.value=''
  try{const result=await request('list',{...condition.value,...page.value});if(token===generation){rows.value=append?[...rows.value,...result.rows]:result.rows;total.value=Number(result.total)}}catch(e){if(token===generation)error.value=e instanceof Error?e.message:'题库查询失败'}finally{if(token===generation)busy.value=false}}
 async function loadJobs(){jobError.value='';try{jobs.value=await request('jobs',{})}catch(e){jobError.value=e instanceof Error?e.message:'职位筛选读取失败'}}
 async function detail(row:Row){const token=++detailGeneration;detailOpen.value=true;detailBusy.value=true;record.value=undefined;error.value='';try{const data=await request('detail',{id:row.id});if(token===detailGeneration&&detailOpen.value)record.value=data}catch(e){if(token===detailGeneration){error.value=e instanceof Error?e.message:'题目详情读取失败';detailOpen.value=false}}finally{if(token===detailGeneration)detailBusy.value=false}}
 async function more(){if(busy.value||rows.value.length>=total.value)return;page.value.page++;await load(false,true);if(error.value)page.value.page--}
 function reset(){condition.value={};void load(true)}
 onMounted(()=>{void load(true);void loadJobs()})
 return {rows,total,jobs,condition,page,busy,error,jobError,record,detailOpen,detailBusy,load,loadJobs,detail,more,reset}
}
