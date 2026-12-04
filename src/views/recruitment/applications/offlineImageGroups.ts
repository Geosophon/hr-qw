export type IntakePage = { file: File; key: string; preview?: string; sha256?: string; uploadPrepared?: boolean }
export type IntakeGroup = { key: string; label: string; reason?: string; kind: 'images' | 'document' | 'unassigned'; pages: IntakePage[]; state: string; message: string; failedFileName?: string; id?: string; jobId?: string; source?: string; recommendJobs?: boolean; recommendJobIds?: string[] }
export const OFFLINE_UPLOAD_MAX_BYTES = 20 * 1024 * 1024
export const OFFLINE_IMAGE_OPTIONS = { maxDimension: 2048, maxPixels: 3000000, targetBytes: 2 * 1024 * 1024, alwaysCompress: true } as const
export type GroupSuggestion = { groups: { pageKeys: string[]; label: string; reason: string }[]; unassigned: string[]; warnings?: string[] }
export const isImage = (file: File) => /\.(png|jpe?g)$/i.test(file.name)
export function newGroup(pages: IntakePage[], kind: IntakeGroup['kind'], label?: string): IntakeGroup {
  return { key: crypto.randomUUID(), label: label || pages[0]?.file.name || '新简历', kind, pages, state: '待收录', message: '' }
}
/** Insert at a boundary in the target's current page order; an omitted index appends. */
export function movePage(groups: IntakeGroup[], sourceKey: string, pageKey: string, targetKey: string, targetIndex?: number): IntakeGroup[] {
  const source = groups.find(group => group.key === sourceKey), target = groups.find(group => group.key === targetKey)
  if (!source || !target || source.id || target.id) return groups
  const sourceIndex = source.pages.findIndex(page => page.key === pageKey)
  if (sourceIndex < 0) return groups
  const boundary = targetIndex ?? target.pages.length
  if (!Number.isInteger(boundary) || boundary < 0 || boundary > target.pages.length) return groups
  const index = boundary - (source === target && sourceIndex < boundary ? 1 : 0)
  if (source === target && sourceIndex === index) return groups
  const page = source.pages[sourceIndex]!
  return groups.map((group): IntakeGroup => {
    if (group !== source && group !== target) return group
    const pages = group.pages.filter(item => item.key !== pageKey)
    if (group === target) pages.splice(index, 0, page)
    return { ...group, pages, kind: group.kind === 'unassigned' ? 'unassigned' : pages.every(page => isImage(page.file)) ? 'images' : 'document', reason: undefined }
  }).filter(group => group.pages.length)
}
/** Verify the suggestion covers exactly the current files before replacing any human work. */
export function applySuggestion(groups: IntakeGroup[], suggestion: GroupSuggestion): IntakeGroup[] {
  const preserved = groups.filter(group => group.id || group.pages.some(page => !isImage(page.file)))
  const pages = groups.filter(group => !group.id && group.pages.every(page => isImage(page.file))).flatMap(group => group.pages)
  const byKey = new Map(pages.map(page => [page.key, page]))
  const assigned = [...suggestion.groups.flatMap(group => group.pageKeys), ...suggestion.unassigned]
  if (assigned.length !== pages.length || new Set(assigned).size !== pages.length || assigned.some(key => !byKey.has(key)) || suggestion.groups.some(group => !group.pageKeys.length)) throw new Error('分组建议与当前图片不一致，请重新分组')
  const result = suggestion.groups.map(group => ({ ...newGroup(group.pageKeys.map(key => byKey.get(key)!), 'images', group.label), reason: group.reason }))
  if (suggestion.unassigned.length) result.push({ ...newGroup(suggestion.unassigned.map(key => byKey.get(key)!), 'unassigned', '待归组'), reason: '归属不确定，请逐页选择所属简历；每张图片也可单独收录。' })
  return [...preserved, ...result]
}

/** Small preview only for grouping; final intake still uploads the normalized source image. */
export async function groupingPreview(file: File): Promise<{ name: string; data: string }> {
  if (file.size > 50 * 1024 * 1024) throw new Error('图片过大，请选择50MB以内的图片或手工分组')
  const url = URL.createObjectURL(file), image = new Image(), canvas = document.createElement('canvas')
  try {
    image.src = url; await image.decode()
    const scale = Math.min(1, 1800 / image.naturalWidth, 1800 / image.naturalHeight)
    canvas.width = Math.max(1, Math.floor(image.naturalWidth * scale)); canvas.height = Math.max(1, Math.floor(image.naturalHeight * scale))
    const context = canvas.getContext('2d'); if (!context) throw new Error('当前浏览器无法生成分组预览')
    context.fillStyle = '#fff'; context.fillRect(0, 0, canvas.width, canvas.height); context.drawImage(image, 0, 0, canvas.width, canvas.height)
    for (const quality of [0.88, 0.75, 0.6]) {
      const encoded = canvas.toDataURL('image/jpeg', quality).split(',')[1]!
      if (encoded.length <= 200 * 1024 * 4 / 3) return { name: file.name.replace(/\.(png|jpe?g)$/i, '.jpg'), data: encoded }
    }
    throw new Error('图片文字较多，无法生成清晰的分组预览，请手工分组')
  } finally { image.src = ''; canvas.width = 1; canvas.height = 1; URL.revokeObjectURL(url) }
}

/** Unchanged groups follow batch defaults; explicit choices stay local to the group. */
export function intakeGroupSelection(group: Pick<IntakeGroup, 'jobId' | 'recommendJobs' | 'recommendJobIds'>, defaultJobId = '', defaultRecommend = false, defaultRecommendJobIds: string[] = []) {
  const jobId = group.jobId ?? defaultJobId
  const recommendJobs = jobId === 'uncertain' && (group.recommendJobs ?? (defaultJobId === 'uncertain' && defaultRecommend))
  return { jobId, recommendJobs, recommendJobIds: recommendJobs ? [...new Set(group.recommendJobIds ?? defaultRecommendJobIds)] : [] }
}
