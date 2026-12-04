<script setup lang="ts">
defineProps<{content:string;reasoning?:string;pending?:boolean;incomplete?:boolean;truncated?:boolean;usage?:unknown;latencyMs?:number}>()
function formatted(value:string){try{return JSON.stringify(JSON.parse(value),null,2)}catch{return value}}
</script>
<template>
 <section class="model-stream-output" aria-label="智能体流式输出">
  <details v-if="reasoning" open class="model-reasoning"><summary>思考过程（模型返回）</summary><pre>{{reasoning}}</pre></details>
  <p v-else class="model-output-note">{{pending?'等待模型输出…':'模型接口未返回思考过程。'}}</p>
  <h3>解析结果／最终回复</h3>
  <pre>{{content?formatted(content):pending?'等待解析结果…':'尚无模型回复'}}</pre>
  <el-alert v-if="incomplete" title="本次解析或连接未完整结束，已收到的内容仅供查看。" type="warning" :closable="false"/>
  <el-alert v-if="truncated" title="模型达到输出上限，本次回复不完整。" type="warning" :closable="false"/>
  <p v-if="latencyMs!=null||usage" class="model-output-note">{{latencyMs!=null?`耗时 ${latencyMs}ms · `:''}}用量 {{usage||'服务尚未返回'}}</p>
 </section>
</template>
<style scoped>
.model-stream-output{min-width:0}.model-stream-output h3{font-size:13px;margin:14px 0 6px}.model-stream-output pre{font-family:inherit;font-size:13px;line-height:1.7;white-space:pre-wrap;overflow-wrap:anywhere;margin:8px 0}.model-reasoning{margin-top:12px;padding:10px 12px;background:var(--el-fill-color-light);border-radius:6px}.model-reasoning summary{font-size:13px;color:var(--el-color-primary);cursor:pointer}.model-output-note{font-size:12px;line-height:1.7;color:var(--el-text-color-secondary);margin:8px 0}
</style>
