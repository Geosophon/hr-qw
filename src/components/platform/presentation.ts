import type { InjectionKey, Ref } from 'vue'
export interface DisplayColumn { field?: string; title?: string; visible?: boolean; [key: string]: unknown }
export interface PagePresentation {
  columns: Ref<DisplayColumn[]>
  hidden: Ref<string[]>
  density: Ref<'compact' | 'normal' | 'relaxed'>
  count: Ref<number | undefined>
  refresh: () => void
}
export const pagePresentationKey: InjectionKey<PagePresentation> = Symbol('hr-platform-presentation')
export const refreshBusinessKey: InjectionKey<() => void> = Symbol('hr-refresh-business')
