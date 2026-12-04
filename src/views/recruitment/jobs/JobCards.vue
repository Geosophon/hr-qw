<script setup lang="ts">
import { computed, inject, ref, watch } from 'vue'
import { FolderOpened, ArrowDown } from '@element-plus/icons-vue'
import { useMenuStore, type Row } from '@skzz/libs-base'
import { pagePresentationKey, type DisplayColumn } from '@/components/platform/presentation'
const props = defineProps<{ datas?: Row[]; columns?: DisplayColumn[]; ops?: Row }>()
const emit = defineEmits<{ modify: [button: Row,row: Row]; detail: [button: Row,row: Row]; publish: [button: Row,row: Row]; close: [button: Row,row: Row]; history: [button: Row,row: Row]; delete: [button: Row,row: Row]; configureInterviewers: [button: Row,row: Row] }>()
const presentation = inject(pagePresentationKey, undefined)
const menus = useMenuStore()
watch(() => props.columns, cols => { if(presentation) presentation.columns.value=cols || [] },{immediate:true})
const fields = computed(() => (props.columns || []).filter(c => c.field && c.field !== 'title' && c.title && c.visible !== false && !presentation?.hidden.value.includes(c.field)))
const expanded = ref<Record<string, boolean>>({})
function visibleFields(row: Row) { return expanded.value[String(row.id)] ? fields.value : fields.value.slice(0, 4) }
function buttons(row: Row): Row[] {
  return (props.ops?.btns || []).map((entry: Row) => entry.btn).filter((button: Row) => {
    const definition=menus.buttons?.jobList?.find((b: Row)=>b.buttonId===button.buttonId)
    return definition && (!props.ops?.filter || props.ops.filter(definition,row))
  })
}
function action(button: Row,row: Row) {
  const event=String(button.event)
  switch(event) {
    case 'configureInterviewers': emit('configureInterviewers',button,row); break
    case 'modify': emit('modify',button,row); break
    case 'detail': emit('detail',button,row); break
    case 'publish': emit('publish',button,row); break
    case 'close': emit('close',button,row); break
    case 'history': emit('history',button,row); break
    case 'delete': emit('delete',button,row); break
  }
}
</script>
<template>
  <div class="hr-record-grid">
    <el-empty v-if="!datas?.length" description="暂无职位" />
    <article v-for="(row,index) in datas" :key="row.id" class="hr-record-card">
      <header v-if="!presentation?.hidden.value.includes('title')"><span class="hr-record-card__icon"><el-icon><FolderOpened /></el-icon></span><div><small>职位</small><h2>{{ row.title }}</h2></div></header>
      <dl><div v-for="column in visibleFields(row)" :key="column.field"><dt>{{ column.title }}</dt><dd><slot v-if="column.slot" :name="String(column.slot)" :scope="{row}">{{ row[column.field!] ?? '—' }}</slot><template v-else>{{ row[column.field!] ?? '—' }}</template></dd></div></dl>
      <button v-if="fields.length>4" class="card-expand-toggle" :aria-expanded="!!expanded[String(row.id)]" :aria-label="expanded[String(row.id)]?'收起更多字段':'展开更多字段'" @click="expanded[String(row.id)]=!expanded[String(row.id)]"><el-icon :class="{'is-expanded':expanded[String(row.id)]}"><ArrowDown /></el-icon></button>
      <footer><small>第 {{index+1}} 条记录</small>
        <zz-button v-for="button in buttons(row).slice(0,2)" :key="button.buttonId" menu-id="jobList" :btn="button" :handler="(_: string, definition: Row) => action(definition,row)" />
        <el-dropdown v-if="buttons(row).length > 2" trigger="click" placement="bottom-end">
          <el-button type="primary" link>更多</el-button>
          <template #dropdown><el-dropdown-menu><el-dropdown-item v-for="button in buttons(row).slice(2)" :key="button.buttonId"><zz-button menu-id="jobList" :btn="button" :handler="(_: string, definition: Row) => action(definition,row)" /></el-dropdown-item></el-dropdown-menu></template>
        </el-dropdown>
      </footer>
    </article>
  </div>
</template>
