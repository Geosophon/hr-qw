<script setup lang="ts">
import { computed, onMounted, provide, ref } from 'vue'
import { Download } from '@element-plus/icons-vue'
import { FormConfig } from '@skzz/components-base'
import { useWindowSize } from '@vueuse/core'
import { refreshBusinessKey } from '@/components/platform/presentation'
import { reportValue, useRecruitmentSummary, type Column } from '@/domain/recruitmentSummary'
import ApplicationSort from '@/views/recruitment/applications/ApplicationSort.vue'

const { state, canExport, dirty, search, reset, changeSorts, changePage, changeSize, refresh, exportWorkbook } = useRecruitmentSummary()
const { width } = useWindowSize()
const formKey = ref(0)
const conditionConfig = computed(() => FormConfig.fromRows([{
  formItems: (state.config?.filters ?? []).map(field => {
    const item = { id: field.field, model: field.field, span: 24 }
    const attrs = { label: field.title, clearable: true }
    if (field.kind === 'search') {
      return { ...item, type: 'ZZInput', attrs: { ...attrs, placeholder: '请输入' + field.title, maxlength: 120 } }
    }
    if (field.kind === 'select') {
      return {
        ...item, type: 'ZZSelect', options: field.options,
        attrs: { ...attrs, placeholder: '全部', multiple: true, filterable: true, collapseTags: true, collapseTagsTooltip: true },
      }
    }
    return {
      ...item, type: 'ZZDatePicker',
      attrs: { ...attrs, type: 'daterange', valueFormat: 'YYYY-MM-DD', rangeSeparator: '至', startPlaceholder: '开始日期', endPlaceholder: '结束日期' },
    }
  }),
}]))
const groups = computed(() => {
  const columns: { key: string; title: string; columns: Column[] }[] = []
  for (const column of state.config?.columns ?? []) {
    const key = column.group || column.field
    const previous = columns.at(-1)
    if (previous?.key === key) previous.columns.push(column)
    else columns.push({ key, title: column.group || column.title, columns: [column] })
  }
  return columns
})
const page = computed(() => ({ page: state.page, pageSize: state.pageSize }))
const paginationConfig = computed(() => ({
  ...page.value, count: state.total, pageSizes: [20, 50, 100], autoScroll: false,
  layout: width.value <= 520 ? 'prev, pager, next' : 'total, sizes, prev, pager, next, jumper',
}))
function resetConditions() {
  formKey.value++
  void reset()
}
function sort(sorts: typeof state.sorts) {
  state.sorts = sorts
  void changeSorts()
}
function paginate({ page: nextPage, limit }: { page: number; limit: number }) {
  if (limit !== state.pageSize) void changeSize(limit)
  else if (nextPage !== state.page) void changePage(nextPage)
}

provide(refreshBusinessKey, refresh)
onMounted(search)
</script>

<template>
  <zz-page v-loading="state.busy" list-title="招聘信息汇总表" :list-count="state.total" class="recruitment-report" table-only>
    <template #btn>
      <el-button v-if="canExport" type="primary" :icon="Download" :loading="state.exporting" :disabled="state.busy || !state.loaded || dirty" @click="exportWorkbook">导出 Excel</el-button>
    </template>
    <template #condition>
      <ZZForm v-if="state.config?.filters.length" :key="formKey" v-model="state.input" :form-config="conditionConfig" inline hidden-submit show-reset @submit="search" @reset="resetConditions" />
    </template>
    <template #listTools>
      <ApplicationSort v-if="state.config?.sortOptions.length" :key="formKey" :field-options="state.config.sortOptions" sequential @change="sort" />
    </template>
    <template #top>
      <el-alert v-if="state.issue" :title="state.issue" type="error" :closable="false"><el-button link type="primary" @click="search">重试查询</el-button></el-alert>
      <el-alert v-if="state.exportIssue" :title="state.exportIssue" type="error" :closable="false" />
    </template>
    <template #grid>
      <el-table :data="state.rows" row-key="id" height="100%" :empty-text="state.issue ? '报表暂不可用' : '暂无匹配记录'" aria-label="招聘信息汇总表">
        <template v-for="group in groups" :key="group.key">
          <el-table-column v-if="group.columns.length > 1" :label="group.title" align="center">
            <el-table-column v-for="column in group.columns" :key="column.field" :label="column.title" :min-width="column.width" show-overflow-tooltip>
              <template #default="{ row }">{{ reportValue(row, column) }}</template>
            </el-table-column>
          </el-table-column>
          <el-table-column v-else :label="group.title" :min-width="group.columns[0]!.width" :fixed="['number', 'candidateName', 'jobTitle'].includes(group.key)" show-overflow-tooltip>
            <template #default="{ row }">{{ reportValue(row, group.columns[0]!) }}</template>
          </el-table-column>
        </template>
      </el-table>
    </template>
    <template #pagination>
      <pagination v-if="state.loaded" :model-value="page" :config="paginationConfig" @pagination="paginate" />
    </template>
  </zz-page>
</template>

<style scoped>
.recruitment-report :deep(.el-range-editor) {
  width: 100%;
  min-width: 0;
}
.recruitment-report :deep(.el-table__header th.el-table__cell) {
  padding-block: 4px;
}
.recruitment-report :deep(.el-table__header th.el-table__cell > .cell) {
  line-height: 20px;
}
@media (max-width: 1240px) {
  .recruitment-report :deep(.hr-shared-toolbar) {
    flex-basis: auto;
    flex-wrap: wrap;
    row-gap: 0;
  }
  .recruitment-report :deep(.application-sort) {
    order: 1;
    width: 100%;
    justify-content: flex-start;
  }
}
</style>
