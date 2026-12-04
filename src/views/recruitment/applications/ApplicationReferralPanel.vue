<script setup lang="ts">
import {ref,watch} from 'vue'
import {useDataService,type Row} from '@skzz/libs-base'
import {ElMessage} from 'element-plus'
const props=defineProps<{record:Row;menu:string}>()
const emit=defineEmits<{changed:[]}>()
const service=useDataService(props.menu)
const editing=ref(false),busy=ref(false),isReferral=ref(false),referrerName=ref('')
watch(()=>[props.record.id,props.record.revision],()=>{editing.value=false})
function edit(){isReferral.value=props.record.snapshot?.isReferral===true;referrerName.value=props.record.snapshot?.referrerName||'';editing.value=true}
async function save(){
  if(busy.value||!props.record.canEditReferral)return
  if(isReferral.value&&!referrerName.value.trim()){ElMessage.error('请填写推荐人姓名');return}
  busy.value=true
  try{
    await service.button('audit').exec({'recruitment.saveReferral':{id:props.record.id,expectedRevision:props.record.revision,isReferral:isReferral.value,referrerName:isReferral.value?referrerName.value.trim():''}})
    editing.value=false;ElMessage.success('内推信息已保存');emit('changed')
  }catch(e:unknown){ElMessage.error(e instanceof Error?e.message:'保存失败，请刷新详情后重试')}
  finally{busy.value=false}
}
</script>
<template>
  <section class="application-referral" aria-label="内推信息">
    <div class="referral-heading"><h3>内推信息</h3><zz-button v-if="record.canEditReferral&&!editing" :btn="{buttonId:'audit',label:'修改内推信息'}" :handler="edit"/></div>
    <el-form v-if="editing" label-position="top">
      <el-form-item label="是否内推"><el-switch v-model="isReferral" aria-label="是否内推" active-text="是" inactive-text="否" :disabled="busy" @change="referrerName=''"/></el-form-item>
      <el-form-item v-if="isReferral" label="推荐人" required><el-input v-model="referrerName" aria-label="推荐人" placeholder="请输入推荐人姓名" maxlength="80" show-word-limit :disabled="busy"/></el-form-item>
      <div class="referral-actions"><el-button :disabled="busy" @click="editing=false">取消</el-button><el-button type="primary" :loading="busy" @click="save">保存内推信息</el-button></div>
    </el-form>
    <p v-else>是否内推：{{record.snapshot?.isReferral===undefined?'未填写':record.snapshot.isReferral?'是':'否'}}<template v-if="record.snapshot?.isReferral"> · 推荐人：{{record.snapshot.referrerName||'未填写'}}</template></p>
  </section>
</template>
<style scoped>
.application-referral{margin:12px 0;padding:16px;border:1px solid var(--el-border-color-lighter);border-radius:8px;font-size:14px;overflow-wrap:anywhere}.referral-heading,.referral-actions{display:flex;align-items:center;gap:12px;flex-wrap:wrap}.referral-heading{justify-content:space-between;margin-bottom:12px}.referral-heading h3{margin:0;font-size:16px}.application-referral p{margin:0}.application-referral .el-form{max-width:480px}
</style>
