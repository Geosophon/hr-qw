import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)
const source = fs.readFileSync(new URL('../src/views/manual/manual.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
const mod = { exports: {} }
new Function('require', 'exports', 'module', js)(require, mod.exports, mod)
const { readManual, searchManual, searchExcerpt, renderSection } = mod.exports
const manual = fs.readFileSync(new URL('../../docs/manual-pc.md', import.meta.url), 'utf8')
const sections = readManual(manual)

test('reader includes all 18 chapters with unique anchors and omits maintenance appendix', () => {
  assert.equal(sections.filter(section => section.level === 2).length, 18)
  assert.equal(new Set(sections.map(section => section.id)).size, sections.length)
  assert.equal(sections.some(section => section.title.includes('功能依据')), false)
  assert.ok(sections.find(section => section.title === '12.3 AI辅助填写面试评价'))
  assert.ok(sections.find(section => section.title === '13.4 退回与驳回的接收人'))
  assert.ok(sections.find(section => section.title === '13.5 审批企微消息与详情跳转'))
})
test('full text search matches body, title, chapter, case and whitespace', () => {
  assert.ok(searchManual(sections, '60000').some(section => section.title.includes('AI辅助')))
  assert.ok(searchManual(sections, '原来实际通过').some(section => section.title.includes('退回与驳回')))
  assert.ok(searchManual(sections, '  ofFer  ').length > 0)
  assert.ok(searchManual(sections, '十三 Offer管理').length >= 8)
  assert.deepEqual(searchManual(sections, '   '), sections)
  assert.deepEqual(searchManual(sections, '不存在的手册关键词_123'), [])
})
test('configuration names with underscores remain searchable in the manual', () => {
  const settings = readManual('# 手册\n\n## 一 配置\n\n服务开关：`HR_MEETING_ENABLED=true`，`HR_MAIL_CAPTURE_ENABLED=false`。')
  for (const keyword of ['HR_MEETING_ENABLED', 'hr_mail_capture_enabled']) {
    const matches = searchManual(settings, keyword)
    assert.equal(matches.length, 1)
    assert.ok(searchExcerpt(matches[0], keyword).toLowerCase().includes(keyword.toLowerCase()))
  }
})
test('excerpt shows matching body context', () => {
  const section = sections.find(section => section.title === '13.5 审批企微消息与详情跳转')
  assert.ok(searchExcerpt(section, '入口配置错误').includes('入口配置错误'))
})
test('renders screenshots and tables, prevents unbundled image URLs and local source links', () => {
  const images = { 'images/manual/08-dashboard.jpg': '/assets/08-dashboard-a1.jpg' }
  const html = renderSection('![工作台](images/manual/08-dashboard.jpg)\n\n| 操作 | 说明 |\n| --- | --- |\n| 搜索 | 全文 |\n\n[源码](../server/file.kt)\n\n![外图](https://invalid.example/track.png)\n\n[危险](javascript:alert(1))', images)
  assert.ok(html.includes('/assets/08-dashboard-a1.jpg'))
  assert.ok(html.includes('loading="lazy"'))
  assert.ok(html.includes('<table>'))
  assert.equal(html.includes('href="../'), false)
  assert.equal(html.includes('https://invalid.example'), false)
  assert.equal(html.includes('javascript:'), false)
})
test('every manual screenshot is present on disk', () => {
  const paths = [...manual.matchAll(/!\[[^\]]*\]\((images\/manual\/[^)]+)\)/g)].map(match => match[1])
  assert.equal(paths.length, 33)
  assert.ok(paths.every(path => !path.includes('05-access')))
  for (const path of paths) assert.ok(fs.existsSync(new URL(`../../docs/${path}`, import.meta.url)), path)
})
test('headings inside fenced code do not become directory entries', () => {
  const input = '# 手册\n\n## 一 说明\n\n```md\n## 伪章节\n```\n\n### 1.1 操作\n正文'
  assert.deepEqual(readManual(input).map(section => section.title), ['阅读说明', '一 说明', '1.1 操作'])
})
test('recent task instructions are searchable from the manual menu and point to current workflows', () => {
  const updates = sections.find(section => section.title === '1.1 本次更新与操作入口')
  assert.ok(updates)
  for (const keyword of ['图片压缩', '失败文件', '简历来源', '重新初筛', '初筛结论', '合并图片收录', '主简历', '撤回', '图片顺序', '拆分', '重复收录', '复用', '原投递从列表隐藏', 'PDF', '面试设置', '流式', '分钟', '面试时长', '手动时段', '历史补录', '无匹配', '无缓冲', '失败原因', '三级排序', '结论导航', '回顶', '阅读式面试评价报告', '企微通知']) {
    assert.ok(searchManual(sections, keyword).some(section => section.id === updates.id), keyword)
  }
  for (const title of ['9.2 线下单份和批量收录', '9.5 后台解析与核对', '9.6 主动初筛与初筛复核', '9.10 撤回已确认收录', '9.11 调整简历详情中的图片顺序', '9.12 拆分误合并的线下简历']) assert.ok(sections.find(section => section.title === title))
  const upload = sections.find(section => section.title === '9.2 线下单份和批量收录')
  for (const text of ['20MB', '2048像素', '300万像素', '2MB', '重试复用处理结果', '失败文件名和原因']) assert.ok(upload.text.includes(text), text)
  const merge = sections.find(section => section.title === '9.9 合并已收录的多页图片')
  assert.ok(merge)
  for (const text of ['选择主简历', '跨职位', '重新检查', '归并投递历史', '已有投递']) assert.ok(merge.text.includes(text), text)
  const split = sections.find(section => section.title === '9.12 拆分误合并的线下简历')
  for (const text of ['第 1 份', 'PDF', 'Word', '独立收录', '原文件', '重新解析', '面试历史', '查看已有收录', '复用同岗位', '重新检查重复收录', '当前记录自身和归档历史不阻止拆分']) assert.ok(split.text.includes(text), text)
  const applications = sections.find(section => section.title === '9.1 查询和详情')
  for (const text of ['状态可多选', '清空后查询全部状态', '初筛中', '待初筛复核', '列表上方的横条']) assert.ok(applications.text.includes(text), text)
  const withdraw = sections.find(section => section.title === '9.10 撤回已确认收录')
  for (const text of ['原投递从', '恢复原投递', '删除', '历史']) assert.ok(withdraw.text.includes(text), text)
  const entry = fs.readFileSync(new URL('../src/views/manual/index.vue', import.meta.url), 'utf8')
  for (const title of ['1.1 本次更新与操作入口', '6.6 交互测试与流式输出排查', '9.9 合并已收录的多页图片', '9.10 撤回已确认收录', '9.11 调整简历详情中的图片顺序', '9.12 拆分误合并的线下简历', '10.2 编辑面试设置', '11.3 人工面试在线确认', '11.8 自己填写面试时段', '11.9 补录历史人工面试', '11.10 看懂排期失败提示', '9.1 查询和详情', '9.13 投递记录三级排序', '12.2 公司面试评价表', '14.3 面试协作企微通知与跳转']) {
    assert.ok(sections.some(section => section.title === title), title)
    assert.ok(entry.includes(title), title)
  }
  const binding = sections.find(section => section.title === '9.7 初筛通过后的可选绑定')
  assert.ok(binding.text.includes('6位数字码'))
  assert.ok(binding.text.includes('保留前导0'))
})
test('manual explains minute precision, default duration, manual slots and historical recording', () => {
  const scheduling = sections.find(section => section.title === '11.3 人工面试在线确认')
  for (const text of ['当前分钟', '不需要秒', '当天00:00至次日00:00', '清空不填也按30分钟', '15、45或60', '重新匹配', '24小时']) assert.ok(scheduling.text.includes(text), text)
  const custom = sections.find(section => section.title === '11.8 自己填写面试时段')
  for (const text of ['都不选，自己填写时段', '添加手动时段', '删除', '1至12', '10:45', '替换自动匹配', '冲突', '周额度']) assert.ok(custom.text.includes(text), text)
  const history = sections.find(section => section.title === '11.9 补录历史人工面试')
  for (const text of ['历史日期', '即使没有空闲时段', '无需改为手动填写', '范围包含未来时间', '登记线下确认', '实际沟通时间', '双方确认', '点击“提交”', '“保存”草稿']) assert.ok(history.text.includes(text), text)
  const diagnostics = sections.find(section => section.title === '11.10 看懂排期失败提示')
  for (const text of ['不增加前后缓冲', '10:00', '09:59', '候选人时间冲突', '面试官时间冲突', '北京时间', '周一至周日', '每周上限', '两种原因分别列出', '最多展示5项']) assert.ok(diagnostics.text.includes(text), text)
  const offline = sections.find(section => section.title === '11.4 HR登记线下确认')
  assert.equal(offline.text.includes('至少30分钟'), false)
  assert.ok(offline.text.includes('允许登记过去时间'))
  for (const keyword of ['自己填写面试时段', '补录历史人工面试']) assert.ok(searchManual(sections, keyword).length > 0)
})
test('afternoon mailbox and meeting workflows are visible in the reader and its update shortcuts', () => {
  const entry = fs.readFileSync(new URL('../src/views/manual/index.vue', import.meta.url), 'utf8')
  const updates = sections.find(section => section.title === '1.1 本次更新与操作入口')
  for (const title of ['6.7 邮箱采集配置', '9.14 邮箱采集记录与转入收录', '11.6 会议安排', '11.1 统一入口和轮次', '4.2 导航 筛选和保存']) {
    assert.ok(sections.some(section => section.title === title), title)
    assert.ok(entry.includes(title), title)
  }
  for (const keyword of ['邮箱采集', '自动刷新', '确认发送', '只读简历', '面试结果', '轮次', '阶段颜色', '面包屑']) {
    assert.ok(searchManual(sections, keyword).some(section => section.id === updates.id), keyword)
  }
  const capture = sections.find(section => section.title === '9.14 邮箱采集记录与转入收录')
  for (const text of ['采集邮箱名称或地址', '间隔5秒', '取消勾选', '加载遮罩', '不确定时才读正文', '已读/未读', '确认收录', '待初筛', '恢复原转入']) assert.ok(capture.text.includes(text), text)
  const meeting = sections.find(section => section.title === '11.6 会议安排')
  for (const text of ['确认发送', '暂不发送', '收件人', '不会创建面试官日程', '不代表送达', '兼容迁移', '尚未验收', '未知结果']) assert.ok(meeting.text.includes(text), text)
  assert.equal(manual.includes('尚无可操作的采集入口'), false)
})

test('meeting timing policy and background polling guidance are searchable with exact configuration names', () => {
  for (const keyword of ['当前时间＋5分钟', '历史会议只能手动粘贴会议链接', '400034']) {
    assert.ok(searchManual(sections, keyword).some(section => section.title.startsWith('11.')), keyword)
  }
  for (const keyword of ['HR_AGENT_QUEUE_INTERVAL_SECONDS', 'HR_AGENT_OPERATION_INTERVAL_SECONDS', 'HR_MAIL_CAPTURE_INTERVAL_SECONDS', 'HR_OFFER_DOCUMENTS_INTERVAL_SECONDS', 'HR_WORKER_INTERVAL_SECONDS']) {
    assert.ok(searchManual(sections, keyword).some(section => section.title.startsWith('6.8 ')), keyword)
  }
})

test('PC entry uses only its desktop manual and excludes mobile and applicant instructions', () => {
  const entry = fs.readFileSync(new URL('../src/views/manual/index.vue', import.meta.url), 'utf8')
  assert.ok(entry.includes('docs/manual-pc.md?raw'))
  assert.equal(entry.includes('docs/manual.md?raw'), false)
  assert.equal(searchManual(sections, '移动端').length, 0)
  assert.equal(searchManual(sections, '底部导航').length, 0)
  assert.equal(sections.some(section => section.title === '十六 应聘端操作'), false)
  assert.ok(sections.some(section => section.title === '十六 候选人协作与进度跟进'))
})
