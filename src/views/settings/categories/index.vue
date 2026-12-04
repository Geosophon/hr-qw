<script setup lang="ts">
import { computed, nextTick, onActivated, onBeforeUnmount, onMounted, provide, ref } from 'vue'
import { FormConfig } from '@skzz/components-base'
import { Constant, dataset, resolveDataset, rows, useDataService, type Dataset, type Row } from '@skzz/libs-base'
import { useWindowSize } from '@vueuse/core'
import { ElMessage, ElMessageBox } from 'element-plus'
import RecordCards from '@/views/recruitment/RecordCards.vue'
import { refreshBusinessKey } from '@/components/platform/presentation'
const service=useDataService('jobCategoryList'), { width }=useWindowSize()
const data=ref<Dataset>({}), condition=ref<Row>({}), page=ref({ page:1,pageSize:20 })
const conditionFC=ref(FormConfig.fromRows([])), editorFC=ref(FormConfig.fromRows([]))
const options=ref<Row[]>([]), form=ref<Row>({}), formRef=ref<any>(), modal=ref(false), busy=ref(false), error=ref('')
interface CategoryNode { id:string; name:string; status:string; children:CategoryNode[] }
const categories=ref<Row[]>([]), selectedId=ref(''), treeKeyword=ref('')
const treeRef=ref<{filter:(value:string)=>void;setCurrentKey:(value?:string)=>void}>()
const categoryTree=computed(()=>{
  const nodes=new Map<string,CategoryNode>(), roots:CategoryNode[]=[]
  const ordered=[...categories.value].sort((a,b)=>Number(a.sortOrder||0)-Number(b.sortOrder||0)||String(a.id).localeCompare(String(b.id),'en',{numeric:true}))
  for(const row of ordered)nodes.set(String(row.id),{id:String(row.id),name:String(row.name),status:String(row.status),children:[]})
  for(const row of ordered){const node=nodes.get(String(row.id))!,parent=nodes.get(String(row.parentId||''));if(parent)parent.children.push(node);else roots.push(node)}
  return roots
})
const filteredRows=computed(()=>{
  const keyword=String(condition.value.name||'').trim().toLocaleLowerCase(),status=String(condition.value.status||'')
  return categories.value.filter(row=>(!selectedId.value||String(row.id)===selectedId.value||String(row.parentId)===selectedId.value)
    &&(!keyword||String(row.name).toLocaleLowerCase().includes(keyword))&&(!status||row.status===status))
})
const listRows=computed(()=>filteredRows.value.slice((page.value.page-1)*page.value.pageSize,page.value.page*page.value.pageSize))
const pageInfo=computed(()=>({...page.value,count:filteredRows.value.length}))
function query(){page.value.page=1}
function selectCategory(node?:CategoryNode){selectedId.value=node?.id||'';treeRef.value?.setCurrentKey(selectedId.value||undefined);query()}
function filterTree(value:string,node:CategoryNode){return !value||node.name.toLocaleLowerCase().includes(value.toLocaleLowerCase())}
const tableConfig=computed(()=>({ columns:data.value.columns||[],multiSelect:false,rowConfig:{drag:false},opsWidth:180 }))
const fields=computed(()=> (data.value.formConfig||[]).flatMap((g:any)=>(g.formItems||[]).map((f:any)=>f.model)))
const ops=computed(()=>data.value.buttonConfig||{})
function unwrap(res:any,key:string){const v:any=dataset(res,key);return v?.data??v}
function parentLabel(row:Row){return row.parentName||'一级分类'}
async function load(reset=false){
  if(reset)page.value.page=1
  busy.value=true;error.value=''
  try{const res:any=await service.button('search').query({'jobCategory.list':{page:1,pageSize:100,requireConfig:Constant.RequireAllConfig},'jobCategory.options':{}})
    const result=resolveDataset(res,'jobCategory.list'),all=rows(res,'jobCategory.list')||[]
    const total=Number(result.pageInfo?.count??result.pageInfo?.total??0)
    for(let current=2;all.length<total;current++){
      const next=await service.button('search').query({'jobCategory.list':{page:current,pageSize:100,requireConfig:Constant.RequireDataConfig}})
      const batch=rows(next,'jobCategory.list')||[]
      if(!batch.length)throw new Error('分类数据未完整加载，请刷新重试')
      all.push(...batch)
    }
    data.value=result;categories.value=all;conditionFC.value=FormConfig.fromRows(result.conditionFormConfig||[]);options.value=rows(res,'jobCategory.options')||[]
    if(selectedId.value&&!all.some(row=>String(row.id)===selectedId.value))selectedId.value=''
    page.value.page=Math.min(page.value.page,Math.max(1,Math.ceil(filteredRows.value.length/page.value.pageSize)))
    await nextTick();treeRef.value?.filter(treeKeyword.value);treeRef.value?.setCurrentKey(selectedId.value||undefined)
  }catch(e:any){error.value=e.message||'分类加载失败'}finally{busy.value=false}
}
async function edit(row?:Row){busy.value=true
  try{form.value=row?unwrap(await service.button('detail').query({'jobCategory.detail':{id:row.id}}),'jobCategory.detail'):{status:'enabled',sortOrder:0}
    editorFC.value=FormConfig.fromRows(data.value.formConfig||[])
    editorFC.value.modify({id:'parentId',options:options.value.filter(o=>!o.parentId&&o.value!==form.value.id)})
    if(row)editorFC.value.modify({id:'code',attrs:{disabled:true}})
    modal.value=true
  }catch(e:any){ElMessage.error(e.message||'分类读取失败')}finally{busy.value=false}}
async function save(){if(busy.value)return;const valid=await formRef.value?.validate?.();if(valid===false)return;busy.value=true
  try{const input:Row=Object.fromEntries(fields.value.map((key:string)=>[key,form.value[key]]))
    if(form.value.id)Object.assign(input,{id:form.value.id,expectedRevision:form.value.revision})
    await service.button('save').exec({'jobCategory.save':input});modal.value=false;ElMessage.success('分类已保存');await load()
  }catch(e:any){ElMessage.error(e.message||'分类保存失败')}finally{busy.value=false}}
async function remove(row:Row){
  if(busy.value)return
  try{
    await ElMessageBox.confirm(`确认删除职位分类“${row.name}”？有子分类或仍被职位、面试官使用时无法删除；删除后保留历史记录。`,'删除职位分类',{type:'warning',confirmButtonText:'删除',cancelButtonText:'取消'})
    busy.value=true
    const result=unwrap(await service.button('delete').exec({'jobCategory.delete':{id:row.id,expectedRevision:row.revision}}),'jobCategory.delete')
    if(result?.deleted!==true)throw new Error('分类删除未完成，请刷新后重试')
    await load();ElMessage.success('职位分类已删除')
  }catch(e:unknown){if(e!=='cancel'&&e!=='close')ElMessage.error(e instanceof Error?e.message:'分类删除失败')}finally{busy.value=false}
}
function action(button:Row,row:Row){if(button.buttonId==='modify'||button.buttonId==='detail')edit(row);else if(button.buttonId==='delete')remove(row)}
function reset(){condition.value={};selectCategory()}
provide(refreshBusinessKey,()=>load())
const refresh=()=>load();onMounted(()=>{load();window.addEventListener('hr:refresh-page',refresh)});onActivated(()=>load());onBeforeUnmount(()=>window.removeEventListener('hr:refresh-page',refresh))
</script>
<template>
  <zz-page class="category-page" :view-mode="width<=720?'cards':'table'" v-loading="busy">
    <template #btn><zz-button :btn="{buttonId:'increase'}" :handler="()=>edit()"/></template>
    <template #description><p class="catalog-hint">维护两级职位分类；历史引用保留，停用分类不再用于新职位匹配。</p></template><template #top><el-alert v-if="error" :title="error" type="error" :closable="false"/></template>
    <template #condition><ZZForm v-model="condition" :form-config="conditionFC" inline hidden-submit show-reset @submit="query" @change="query" @reset="reset"/></template>
    <template #leftSide>
      <section class="category-sidebar" aria-label="职位分类树">
        <div class="category-tree-header">
          <header class="category-tree-heading"><strong>职位分类</strong><span>{{categories.length}}</span></header>
          <el-input v-model="treeKeyword" placeholder="搜索分类" aria-label="搜索分类树" clearable @input="treeRef?.filter(treeKeyword)"/>
        </div>
        <div class="category-tree-scroll">
        <button class="category-all" :class="{'is-current':!selectedId}" @click="selectCategory()">全部分类<span>{{categories.length}}</span></button>
        <el-tree ref="treeRef" :data="categoryTree" node-key="id" :props="{label:'name',children:'children'}" :current-node-key="selectedId" :filter-node-method="filterTree" highlight-current default-expand-all :expand-on-click-node="false" empty-text="暂无分类" @node-click="selectCategory">
          <template #default="{data:node}"><span class="category-tree-node" :class="{'is-disabled':node.status==='disabled'}"><span class="category-tree-label" :title="node.name">{{node.name}}</span><small v-if="node.status==='disabled'">停用</small></span></template>
        </el-tree>
        </div>
      </section>
    </template>
    <template #grid="{ viewMode }">
      <RecordCards v-if="viewMode === 'cards'" :datas="listRows" :columns="data.columns" :ops="ops" menu-id="jobCategoryList" @action="action"><template #status="{row}">{{row.status==='enabled'?'启用':'停用'}}</template><template #parentName="{row}">{{parentLabel(row)}}</template></RecordCards>
      <zz-table v-else :datas="listRows" :config="tableConfig" :ops="ops" @modify="(_:any,row:Row)=>edit(row)" @delete="(_:any,row:Row)=>remove(row)"><template #status="{scope}">{{scope.row.status==='enabled'?'启用':'停用'}}</template><template #parentName="{scope}">{{parentLabel(scope.row)}}</template></zz-table>
    </template>
    <template #pagination><pagination v-model="page" :config="pageInfo"/></template>
    <template #modal><el-dialog v-model="modal" :title="form.id?'编辑职位分类':'新增职位分类'" width="min(700px,96vw)" :close-on-click-modal="false" destroy-on-close><ZZForm ref="formRef" v-model="form" :form-config="editorFC" :rules="data.ruleConfig" hidden-submit label-position="top"/><template #footer><el-button @click="modal=false">取消</el-button><zz-button :btn="{buttonId:'save'}" :handler="save"/></template></el-dialog></template>
  </zz-page>
</template>
<style scoped>
.catalog-hint{font-size:13px;color:#94a3b8;margin:0 0 14px}
.category-page :deep(.hr-shared-side){display:flex;overflow:hidden}
.category-sidebar{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0}
.category-tree-header{flex:0 0 auto;padding-bottom:12px;background:#fff}
.category-tree-scroll{flex:1;min-height:0;overflow:auto}
.category-tree-heading{display:flex;align-items:center;justify-content:space-between;margin-bottom:14px;color:#334155;font-size:14px}
.category-tree-heading>span,.category-all>span{font-size:12px;color:#94a3b8}
.category-all{display:flex;align-items:center;justify-content:space-between;width:100%;margin:0 0 6px;padding:9px 12px;border:0;border-radius:4px;background:transparent;color:#475569;font:inherit;text-align:left;cursor:pointer}
.category-all:hover,.category-all.is-current{background:#eef4ff;color:#1951c1}
.category-tree-node{display:flex;align-items:center;gap:6px;min-width:0;flex:1;padding-right:8px;font-size:13px}
.category-tree-label{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.category-tree-node small{flex-shrink:0;font-size:11px;color:#94a3b8}
.category-tree-node.is-disabled{color:#94a3b8}
:deep(.el-tree-node__content){height:34px;border-radius:4px}
:deep(.el-tree-node.is-current>.el-tree-node__content){background:#eef4ff;color:#1951c1}
@media(max-width:1000px){.category-page :deep(.hr-shared-side){flex:0 0 260px;max-height:260px}}
</style>
