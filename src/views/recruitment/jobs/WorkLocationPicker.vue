<script setup lang="ts">
import { computed, ref, watch } from 'vue'
type Region = { code: string; name: string; parentCode: string; level: string }
type Group = { provinceCode: string; cityCodes: string[]; countyCodes: string[] }
type Option = { value: string; label: string; children?: Option[] }
const props = defineProps<{ modelValue: string; location: string; regions: Region[]; disabled?: boolean }>()
const emit = defineEmits<{ 'update:modelValue': [string]; 'update:location': [string] }>()
const index = computed(() => new Map(props.regions.map(r => [r.code, r])))
const groups = computed<Group[]>(() => {
  try { const value = JSON.parse(props.modelValue || '[]'); return Array.isArray(value) ? value : [] }
  catch { return [] }
})
const options = computed<Option[]>(() => {
  const children = new Map<string, Region[]>()
  for (const region of props.regions) children.set(region.parentCode, [...(children.get(region.parentCode) || []), region])
  return props.regions.filter(r => r.level === '1').map(province => ({
    value: province.code, label: province.name,
    children: (children.get(province.code) || []).map(city => ({
      value: city.code, label: ['市辖区', '县'].includes(city.name) ? province.name : city.name,
      children: (children.get(city.code) || []).map(county => ({ value: county.code, label: county.name })),
    })),
  }))
})
const selectedPaths = computed<string[][]>(() => groups.value.flatMap(group => group.cityCodes.flatMap(city => {
  const counties = group.countyCodes.filter(code => index.value.get(code)?.parentCode === city)
  return counties.length ? counties.map(code => [group.provinceCode, city, code]) : [[group.provinceCode, city]]
})))
const cascaderProps = { multiple: true, checkStrictly: true, emitPath: true, expandTrigger: 'click' as const }
const inputPaths = ref<string[][]>([])
let isOpen = false
watch(selectedPaths, value => { if (!isOpen) inputPaths.value = value }, { immediate: true })
function visibleChanged(open: boolean) {
  isOpen = open
  if (!open) inputPaths.value = selectedPaths.value
}
function changed(raw: unknown) {
  const paths = (Array.isArray(raw) ? raw : []).filter(Array.isArray).map(path => path.map(String)) as string[][]
  const previous = new Set(inputPaths.value.map(path => path.join('/')))
  inputPaths.value = paths
  const expanded = paths.flatMap(path => path.length === 1
    ? props.regions.filter(r => r.level === '2' && r.parentCode === path[0]).map(r => [path[0]!, r.code])
    : [path])
  const selected = new Map<string, Group>()
  const names: string[] = []
  const provinces = [...new Set(expanded.map(path => path[0]!))]
  for (const provinceCode of provinces) {
    const province = index.value.get(provinceCode)
    if (!province) continue
    const group: Group = { provinceCode, cityCodes: [], countyCodes: [] }
    for (const cityCode of [...new Set(expanded.filter(p => p[0] === provinceCode).map(p => p[1]!))]) {
      const city = index.value.get(cityCode)
      if (!city || city.parentCode !== provinceCode) continue
      const wholeCity = expanded.some(p => p.length === 2 && p[1] === cityCode)
      const counties = [...new Set(expanded.filter(p => p.length === 3 && p[1] === cityCode).map(p => p[2]!))]
        .filter(code => index.value.get(code)?.parentCode === cityCode)
      const newCity = !previous.has([provinceCode, cityCode].join('/'))
      // Checking a county narrows an existing whole-city selection; checking the city covers all counties.
      const chosen = wholeCity && newCity ? [] : counties
      group.cityCodes.push(cityCode)
      group.countyCodes.push(...chosen)
      const title = ['市辖区', '县'].includes(city.name) ? province.name : province.name + ' / ' + city.name
      names.push(title + (chosen.length ? ' / ' + chosen.map(code => index.value.get(code)!.name).join('、') : ''))
    }
    if (group.cityCodes.length) selected.set(provinceCode, group)
  }
  emit('update:modelValue', JSON.stringify([...selected.values()]))
  emit('update:location', names.join('；'))
}
</script>

<template>
  <div class="work-location-picker">
    <el-cascader :model-value="inputPaths" :options="options" :props="cascaderProps" :disabled="disabled || !regions.length" :show-all-levels="false" filterable clearable collapse-tags collapse-tags-tooltip :max-collapse-tags="3" placeholder="请选择省 / 市 / 县，可多选" aria-label="工作地点省市县" @update:model-value="changed" @visible-change="visibleChanged" />
    <p class="location-note">可跨省多选城市或区县；选中城市表示全市。</p>
    <p v-if="location" class="location-summary">{{ location }}</p>
  </div>
</template>

<style scoped>
.work-location-picker{width:100%}.work-location-picker :deep(.el-cascader),.work-location-picker :deep(.el-cascader .el-input){width:100%!important}.location-note{font-size:12px;line-height:1.6;color:#64748b;margin:6px 0}.location-summary{font-size:13px;color:#334155;line-height:1.6;margin:6px 0}
</style>
