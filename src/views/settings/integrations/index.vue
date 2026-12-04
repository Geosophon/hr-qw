<script setup lang="ts">
defineOptions({name:'hr_integration_settings'})
import { onMounted, provide, ref } from 'vue'
import { dataset, useDataService, type Row } from '@skzz/libs-base'
import { refreshBusinessKey } from '@/components/platform/presentation'
const service=useDataService('integrationSettings'),state=ref<Row>(),busy=ref(false),error=ref('')
async function load(){busy.value=true;error.value='';try{const res=await service.button('search').query({'integration.status':{}});const value=dataset(res,'integration.status') as Row;state.value=value?.data??value}catch(e:unknown){error.value=e instanceof Error?e.message:'集成状态读取失败'}finally{busy.value=false}}
onMounted(load)
provide(refreshBusinessKey,load)
</script>
<template>
  <zz-page v-loading="busy">
    <template #btn><zz-button :btn="{buttonId:'search',label:'刷新状态'}" :handler="load"/></template>
    <template #description>
      <p class="integration-hint">这里只检查当前后端及平台保存的配置。通过不代表供应商授权、成员范围或真实业务已验收；刷新不会创建会议、发送通知或调用模型。<router-link to="/manual">查看操作手册（6.5、2.8、11.11）</router-link></p>
    </template>
    <template #top><el-alert v-if="error" :title="error" type="error" :closable="false"/></template>
    <template #default>
      <section class="integration-grid" aria-label="外部集成配置与验收说明">
        <article v-for="channel in state?.channels" :key="channel.name">
          <div class="integration-heading"><h2>{{channel.name}}</h2><el-tag :type="channel.ready?'warning':'info'">{{channel.statusLabel || (channel.ready?'本项配置检查通过，待实测':'配置检查未通过')}}</el-tag></div>
          <p>{{channel.note}}</p>
          <p v-if="channel.checkScope"><strong>本次检查：</strong>{{channel.checkScope}}</p>
          <el-alert v-if="channel.blocker" :title="channel.blocker" type="warning" :closable="false" show-icon/>
          <p v-if="channel.owner"><strong>处理人员：</strong>{{channel.owner}}</p>
          <details open><summary>配置位置与步骤</summary><ol v-if="channel.configuration?.length"><li v-for="step in channel.configuration" :key="step">{{step}}</li></ol><ul v-else><li v-for="parameter in channel.parameters" :key="parameter">{{parameter}}</li></ul></details>
          <details v-if="channel.verification?.length"><summary>如何验收</summary><ol><li v-for="step in channel.verification" :key="step">{{step}}</li></ol></details>
          <details v-if="channel.troubleshooting?.length"><summary>失败原因与处理</summary><ul><li v-for="step in channel.troubleshooting" :key="step">{{step}}</li></ul></details>
        </article>
      </section>
    </template>
  </zz-page>
</template>
<style scoped>
.integration-hint{color:#64748b;font-size:13px;line-height:1.8}.integration-hint a{margin-left:8px;color:#2563eb}
.integration-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:16px;overflow:auto;height:100%;align-content:start}
.integration-grid article{background:white;padding:20px;border:1px solid #e2e8f0;border-radius:12px;min-width:0}
.integration-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}.integration-grid h2{font-size:16px;margin:0}
.integration-grid p,.integration-grid li{font-size:13px;color:#64748b;line-height:1.8;overflow-wrap:anywhere}.integration-grid ul,.integration-grid ol{padding-left:20px}
.integration-grid details{border-top:1px solid #e2e8f0;margin-top:12px;padding-top:12px}.integration-grid summary{cursor:pointer;font-size:14px;color:#334155}.integration-grid summary:focus-visible{outline:2px solid #2563eb;outline-offset:4px}
@media(max-width:720px){.integration-grid{grid-template-columns:1fr}}
</style>
