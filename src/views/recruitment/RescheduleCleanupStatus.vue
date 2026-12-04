<script setup lang="ts">
defineProps<{previous?:{appointmentId:string;state:string;meetingState:string;calendarState:string}}>()
const meetingLabels:Record<string,string>={manual:'需由原创建人取消外部会议',unknown:'取消结果或原会议创建结果待核查',needs_attention:'取消失败或待处理，请核查原会议',pending:'正在取消',cancelled:'已取消',not_created:'未创建，无需取消'}
const calendarLabels:Record<string,string>={pending:'等待撤销',running:'正在撤销',blocked:'待配置或处理',failed:'撤销失败，请核查',unknown:'外部结果待核查',needs_attention:'尚未确认撤销，请核查',cancelled:'已撤销',not_created:'未发送，无需撤销'}
</script>
<template>
 <section v-if="previous" class="reschedule-cleanup" aria-label="原安排撤销状态">
  <h4>原安排撤销状态</h4>
  <p>原面试安排已作废，旧提醒已停止；外部会议和日程的处理结果如下。</p>
  <p>原会议：{{meetingLabels[previous.meetingState]||'状态待核查'}}</p>
  <p>原日程：{{calendarLabels[previous.calendarState]||'状态待核查'}}</p>
  <p>请核对撤销结果，避免面试官继续使用旧邀请。新会议生成后，仍需预览并确认发送。</p>
 </section>
</template>
<style scoped>.reschedule-cleanup{margin:16px 0;padding:16px;background:var(--el-fill-color-light);border-radius:8px}.reschedule-cleanup p{line-height:1.7;margin:8px 0}</style>
