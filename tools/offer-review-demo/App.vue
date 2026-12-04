<script setup lang="ts">
import Approval from '../../src/views/recruitment/offers/OfferApprovalTimeline.vue'
import Interviews from '../../src/views/recruitment/offers/OfferInterviewCard.vue'
import Resume from '../../src/views/recruitment/offers/OfferResumeCard.vue'
defineProps<{detail:any;records:any[];snapshot:any}>()
</script>
<template><main><h2>Offer详情演示</h2><p class="proof-note">全部资料均为合成数据 · 可点击查看面试评价和简历原件</p><section class="hr-detail-section"><h3>Offer审批</h3><Approval :detail="detail"/></section><Interviews offer-id="1" :records="records"/><Resume offer-id="1" :snapshot="snapshot"/><section class="hr-detail-section current-draft"><h3>当前草稿</h3><p>合成研发工程师岗位 · 条款及文书保持现有操作方式。</p></section></main></template>
