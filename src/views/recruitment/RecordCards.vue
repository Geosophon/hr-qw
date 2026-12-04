<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { FolderOpened, ArrowDown } from '@element-plus/icons-vue'
import { useMenuStore, type Row } from '@skzz/libs-base'
import { pagePresentationKey, type DisplayColumn } from '@/components/platform/presentation'
const props=defineProps<{datas?:Row[];columns?:DisplayColumn[];ops?:Row;menuId:string}>()
const emit=defineEmits<{action:[button:Row,row:Row]}>()
const presentation=inject(pagePresentationKey,undefined),menus=useMenuStore()
watch(()=>props.columns,c=>{if(presentation)presentation.columns.value=c||[]},{immediate:true})
const fields=computed(()=>(props.columns||[]).filter(c=>c.field&&c.title&&c.visible!==false&&!presentation?.hidden.value.includes(c.field)))
const primary = computed(() => fields.value.find(c => /name|title|project|contract|subject|label|account|form/i.test(c.field!)) || fields.value[0])
const cardFields = computed(() => fields.value.filter(c => c.field !== primary.value?.field))
const expanded = ref<Record<string, boolean>>({})
function visibleFields(row: Row) { return expanded.value[String(row.id)] ? cardFields.value : cardFields.value.slice(0, 4) }
function buttons(row:Row):Row[]{return (props.ops?.btns||[]).map((e:Row)=>e.btn).filter((button:Row)=>{const def=menus.buttons?.[props.menuId]?.find((b:Row)=>b.buttonId===button.buttonId);return def&&!def.isHiddenButton&&(!props.ops?.filter||props.ops.filter(def,row))})}
</script>
<template>
<div class="hr-record-grid"><el-empty v-if="!datas?.length" description="暂无记录" />
<article v-for="(row,index) in datas" :key="row.id" class="hr-record-card">
<header><span class="hr-record-card__icon"><el-icon><FolderOpened /></el-icon></span><div><small>{{primary?.title}}</small><h2><slot v-if="primary" :name="String(primary.field)" :row="row" :column="primary">{{row[primary.field!]??'—'}}</slot></h2></div></header>
<dl><div v-for="column in visibleFields(row)" :key="column.field"><dt>{{column.title}}</dt><dd><slot :name="String(column.field)" :row="row" :column="column">{{row[column.field!]??'—'}}</slot></dd></div></dl>
<button v-if="cardFields.length>4" class="card-expand-toggle" :aria-expanded="!!expanded[String(row.id)]" :aria-label="expanded[String(row.id)]?'收起更多字段':'展开更多字段'" @click="expanded[String(row.id)]=!expanded[String(row.id)]"><el-icon :class="{'is-expanded':expanded[String(row.id)]}"><ArrowDown /></el-icon></button>
<footer :class="{'has-custom-actions':$slots.actions}"><small>第 {{index+1}} 条记录</small><slot name="actions" :row="row"><zz-button v-for="button in buttons(row).slice(0,2)" :key="button.buttonId" :menu-id="menuId" :btn="button" :handler="(_:string,definition:Row)=>emit('action',definition,row)"/><el-dropdown v-if="buttons(row).length>2" trigger="click"><el-button link type="primary">更多</el-button><template #dropdown><el-dropdown-menu><el-dropdown-item v-for="button in buttons(row).slice(2)" :key="button.buttonId"><zz-button :menu-id="menuId" :btn="button" :handler="(_:string,definition:Row)=>emit('action',definition,row)"/></el-dropdown-item></el-dropdown-menu></template></el-dropdown></slot></footer>
</article></div>
</template>

<style scoped>.has-custom-actions{flex-wrap:wrap}.has-custom-actions>small{flex-basis:100%;text-align:left}</style>
