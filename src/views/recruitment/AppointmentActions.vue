<script setup lang="ts">
import {computed} from 'vue'
import {ArrowDown} from '@element-plus/icons-vue'
import {useMenuStore,type Row} from '@skzz/libs-base'
const props=defineProps<{row:Row;ops:Row;menuId:string}>()
const emit=defineEmits<{action:[button:Row,row:Row]}>()
const menus=useMenuStore()
const buttons=computed(()=>new Map<string,Row>((props.ops.btns||[]).flatMap((entry:Row)=>{
  const button=menus.buttons?.[props.menuId]?.find((definition:Row)=>definition.buttonId===entry.btn?.buttonId)
  return button&&!button.isHiddenButton&&(!props.ops.filter||props.ops.filter(button,props.row))?[[String(button.buttonId),button] as const]:[]
})))
const primary=computed(()=>['detail','remind','registerConfirmation','meeting','cancel'].flatMap(id=>buttons.value.has(id)?[buttons.value.get(id)!]:[]))
const secondary=computed(()=>['reschedule','noShow'].flatMap(id=>buttons.value.has(id)?[buttons.value.get(id)!]:[]))
function presentation(button:Row):Row{return {...button,...(button.buttonId==='registerConfirmation'&&props.row.canResendCandidateConfirmation===true?{label:'重新发送确认'}:{}),...(button.buttonId==='cancel'&&props.row.feedbackType&&props.row.state==='declined'?{label:'处理反馈'}:{}),type:'primary',size:'small',text:true,link:true,plain:false,circle:false,round:false,color:'var(--el-color-primary)',bgColor:'transparent',style:''}}
</script>
<template>
  <div class="appointment-actions">
    <zz-button v-for="button in primary" :key="button.buttonId" :menu-id="menuId" :btn="presentation(button)" :handler="(_:string,definition:Row)=>emit('action',definition,row)"/>
    <el-dropdown v-if="secondary.length" trigger="click" placement="bottom-end">
      <el-button size="small" text link type="primary">更多<el-icon class="el-icon--right"><ArrowDown/></el-icon></el-button>
      <template #dropdown><el-dropdown-menu class="appointment-actions-menu"><el-dropdown-item v-for="button in secondary" :key="button.buttonId"><zz-button :menu-id="menuId" :btn="presentation(button)" :handler="(_:string,definition:Row)=>emit('action',definition,row)"/></el-dropdown-item></el-dropdown-menu></template>
    </el-dropdown>
  </div>
</template>
<style scoped>
.appointment-actions{display:flex;flex-wrap:wrap;align-items:center;gap:8px;white-space:nowrap}
.appointment-actions :deep(.el-button),.appointment-actions-menu :deep(.el-button){height:24px;margin:0;padding:4px 6px;font-size:12px;font-weight:500;line-height:1;color:var(--el-color-primary);background:transparent;border-color:transparent;border-radius:4px}
.appointment-actions :deep(.el-icon),.appointment-actions-menu :deep(.el-icon){font-size:12px}
.appointment-actions :deep(.el-button:hover),.appointment-actions-menu :deep(.el-button:hover){color:var(--el-color-primary-light-3)!important}
</style>
