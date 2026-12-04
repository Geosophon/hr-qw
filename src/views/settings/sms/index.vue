<script setup lang="ts">
defineOptions({name:'hr_sms_settings'})
import { onMounted, provide, ref } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { ElMessage } from 'element-plus'
import { refreshBusinessKey } from '@/components/platform/presentation'

const service=useDataService('smsSettings'),busy=ref(false),loaded=ref(false),error=ref(''),form=ref<Row>({})
async function request(button:string,target:string,input:Row={}) {
  const result=dataset(await service.button(button).query({[`smsSettings.${target}`]:input}),`smsSettings.${target}`) as Row
  return result?.data??result
}
function assign(value:Row){form.value={...value,accessKeyId:'',accessKeySecret:''};loaded.value=true}
async function load(){
  if(busy.value)return
  busy.value=true;error.value=''
  try{assign(await request('search','detail'))}catch(e:unknown){error.value=e instanceof Error?e.message:'短信配置读取失败'}finally{busy.value=false}
}
async function save(){
  if(busy.value||!loaded.value)return
  busy.value=true;error.value=''
  try{
    const value=form.value
    assign(await request('save','save',{expectedRevision:value.revision,enabled:value.enabled,accessKeyId:value.accessKeyId,
      accessKeySecret:value.accessKeySecret,signName:value.signName,templateCode:value.templateCode,codeParam:value.codeParam,expireParam:value.expireParam}))
    ElMessage.success(form.value.enabled?'短信配置已保存并启用':'短信草稿已保存，补齐后可启用')
  }catch(e:unknown){error.value=e instanceof Error?e.message:'短信配置保存失败'}finally{busy.value=false}
}
onMounted(load)
provide(refreshBusinessKey,load)
</script>

<template>
  <zz-page v-loading="busy">
    <template #btn><zz-button :btn="{buttonId:'search',label:'刷新配置'}" :handler="load"/></template>
    <template #description><p class="sms-description">配置阿里云短信验证码。资料暂未找齐时，可关闭发送并保存草稿，之后继续填写。</p></template>
    <template #top><el-alert v-if="error" :title="error" type="error" :closable="false" show-icon/></template>
    <template #default>
      <section v-if="loaded" class="sms-settings" aria-label="阿里云短信配置">
        <div class="sms-heading"><h2>短信配置</h2><el-tag :type="form.enabled?'success':'info'">{{form.enabled?'已启用':'未启用'}}</el-tag></div>
        <el-form label-position="top" @submit.prevent="save">
          <el-form-item label="短信厂商"><el-input model-value="阿里云" disabled/></el-form-item>
          <el-form-item label="AccessKey ID" required>
            <el-input v-model="form.accessKeyId" type="password" show-password autocomplete="new-password" maxlength="256" :placeholder="form.accessKeyIdConfigured?'已配置，留空保留原值':'请输入 AccessKey ID'"/>
          </el-form-item>
          <el-form-item label="AccessKey Secret" required>
            <el-input v-model="form.accessKeySecret" type="password" show-password autocomplete="new-password" maxlength="256" :placeholder="form.accessKeySecretConfigured?'已配置，留空保留原值':'请输入 AccessKey Secret'"/>
            <p class="sms-help">密钥加密保存且不回显；更换 AccessKey ID 时，请同时填写对应的 Secret。</p>
          </el-form-item>
          <el-form-item label="短信签名（SignName）" required>
            <el-input v-model="form.signName" maxlength="100" placeholder="填写阿里云已审核通过的签名，不含【】"/>
          </el-form-item>
          <el-form-item label="验证码模板号（TemplateCode）" required>
            <el-input v-model="form.templateCode" maxlength="64" placeholder="例如 SMS_482810189"/>
          </el-form-item>
          <div class="sms-variables">
            <el-form-item label="验证码变量名" required><el-input v-model="form.codeParam" maxlength="64" placeholder="例如 code"/><p class="sms-help">模板中 ${code} 对应填写 code。</p></el-form-item>
            <el-form-item label="有效分钟数变量名（选填）"><el-input v-model="form.expireParam" maxlength="64" placeholder="例如 expireMin，没有则留空"/><p class="sms-help">仅在模板含有效时间变量时填写，发送值为 5。</p></el-form-item>
          </div>
          <el-form-item label="启用短信发送"><el-switch v-model="form.enabled"/><p class="sms-help">启用前须填齐必填项，并确认签名、模板和变量名与阿里云审核结果一致。</p></el-form-item>
          <div class="sms-footer"><zz-button :btn="{buttonId:'save',label:form.enabled?'保存并启用':'保存草稿'}" :handler="save"/><span>保存后立即生效；保存操作不发送短信。</span></div>
        </el-form>
      </section>
    </template>
  </zz-page>
</template>

<style scoped>
.sms-description,.sms-help{color:#64748b;font-size:13px;line-height:1.7}.sms-settings{height:100%;overflow:auto;background:#fff;padding:24px;border-radius:10px}.sms-settings :deep(.el-form){max-width:800px}.sms-heading{display:flex;align-items:center;gap:14px;margin-bottom:24px}.sms-heading h2{font-size:18px;margin:0}.sms-help{margin:6px 0 0;width:100%}.sms-variables{display:grid;grid-template-columns:1fr 1fr;gap:20px}.sms-footer{display:flex;align-items:center;gap:16px;padding-bottom:24px}.sms-footer span{font-size:13px;color:#64748b}@media(max-width:720px){.sms-settings{padding:16px}.sms-variables{grid-template-columns:1fr;gap:0}.sms-footer{align-items:flex-start;flex-direction:column}}
</style>
