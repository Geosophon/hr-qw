import type { Row } from '@skzz/libs-base'
import type * as ElementIcons from '@element-plus/icons-vue'

const actionIcons: Record<string, keyof typeof ElementIcons> = {
  search: 'Search', detail: 'View', preview: 'View', download: 'Download',
  increase: 'Plus', modify: 'Edit', save: 'DocumentChecked', remove: 'Delete',
  screen: 'DocumentChecked', audit: 'CircleCheck', review: 'CircleCheck',
  recommend: 'Promotion', invite: 'Message', retry: 'RefreshRight', close: 'CircleClose', decide: 'Select',
  createOffer: 'DocumentAdd', offerDetail: 'Document',
  offlineList: 'FolderOpened', offlinePrepare: 'Upload', offlineDetail: 'View',
  offlineParse: 'DocumentChecked', offlineConfirm: 'CircleCheck', offlineCode: 'Key',
  plan: 'Calendar', confirm: 'CircleCheck', cancel: 'CircleClose', reschedule: 'Calendar',
  registerConfirmation: 'DocumentChecked', meeting: 'VideoCamera', complete: 'CircleCheck',
  noShow: 'Warning', fallback: 'Switch', availability: 'Calendar',
  prepareQuestions: 'DocumentAdd', generateQuestions: 'MagicStick', submit: 'Promotion',
  savePolicy: 'DocumentChecked', publishPolicy: 'Promotion', saveNotice: 'DocumentChecked',
  publishNotice: 'Promotion', status: 'Connection', retryTask: 'RefreshRight',
  reconcile: 'DocumentChecked', privacyRequests: 'Lock', respondPrivacy: 'ChatDotRound',
  calendarRetry: 'RefreshRight', calendarReconcile: 'DocumentChecked',
  saveTemplate: 'DocumentAdd', templateDetail: 'Edit', setTemplateStatus: 'Switch',
}

export function withActionIcon(button: Row): Row {
  // Some views reuse an authorized action ID with a more specific visible meaning.
  const label = String(button.label || '')
  const icon = label.includes('职位推荐') ? 'Promotion'
    : label.includes('重新解析') || label.includes('重试解析') ? 'RefreshRight'
    : label.includes('查看进度') ? 'Timer'
    : label.includes('设为默认') ? 'Star'
    : actionIcons[String(button.buttonId)]
  return icon ? { ...button, icon } : button
}
