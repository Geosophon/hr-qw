<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { Search, Reading } from '@element-plus/icons-vue'
import DOMPurify from 'dompurify'
import source from '../../../../docs/manual-pc.md?raw'
import { readManual, renderSection, searchExcerpt, searchManual } from './manual'

const images = Object.fromEntries(Object.entries(import.meta.glob('../../../../docs/images/manual/*', {
  eager: true, query: '?url', import: 'default',
})).map(([path, url]) => [`images/manual/${path.split('/').pop()}`, String(url)]))
const sections = readManual(source)
const updates = sections.filter(section => ['1.1 本次更新与操作入口', '7.6 按职位配置面试官', '9.17 内推信息维护与筛选', '9.18 分享简历与按接收人重发', '10.3 初筛通过简历与面试意愿', '12.1 面试官本人任务', '2.8 开通会议与日程的业务 API', '5.3 权限排查', '15.7 权限管理', '11.11 会议任务状态与故障排查', '4.2 导航 筛选和保存', '6.7 邮箱采集配置', '9.14 邮箱采集记录与转入收录', '11.1 统一入口和轮次', '11.6 会议安排', '6.5 集成状态及配置位置', '6.8 后台任务等待与轮询间隔', '6.6 交互测试与流式输出排查', '9.1 查询和详情', '9.2 线下单份和批量收录', '9.5 后台解析与核对', '9.6 主动初筛与初筛复核', '9.9 合并已收录的多页图片', '9.10 撤回已确认收录', '9.11 调整简历详情中的图片顺序', '9.12 拆分误合并的线下简历', '9.13 投递记录三级排序', '10.2 编辑面试设置', '11.3 人工面试在线确认', '11.8 自己填写面试时段', '11.9 补录历史人工面试', '11.10 看懂排期失败提示', '12.2 公司面试评价表', '14.3 面试协作企微通知与跳转'].includes(section.title))
const keyword = ref(''), activeId = ref(sections[0]?.id || '')
const reader = ref<HTMLElement>()
const matches = computed(() => searchManual(sections, keyword.value))
const query = computed(() => keyword.value.trim())
const chapters = computed(() => sections.filter(section => section.level <= 2)
  .map(chapter => ({ ...chapter, children: matches.value.filter(section => section.chapterId === chapter.id && section.id !== chapter.id) }))
  .filter(chapter => matches.value.some(section => section.id === chapter.id) || chapter.children.length))
const htmlById = Object.fromEntries(sections.map(section => [section.id, DOMPurify.sanitize(renderSection(section.source, images))]))
function highlighted(html: string): string {
  if (!query.value) return html
  const container = document.createElement('div')
  container.innerHTML = html
  const walker = document.createTreeWalker(container, NodeFilter.SHOW_TEXT)
  const nodes: Text[] = []
  while (walker.nextNode()) nodes.push(walker.currentNode as Text)
  for (const node of nodes) {
    const text = node.textContent || '', lower = text.toLocaleLowerCase(), needle = query.value.toLocaleLowerCase()
    let index = lower.indexOf(needle), offset = 0
    if (index < 0) continue
    const fragment = document.createDocumentFragment()
    while (index >= 0) {
      fragment.append(text.slice(offset, index))
      const mark = document.createElement('mark')
      mark.textContent = text.slice(index, index + needle.length)
      fragment.append(mark)
      offset = index + needle.length
      index = lower.indexOf(needle, offset)
    }
    fragment.append(text.slice(offset))
    node.replaceWith(fragment)
  }
  return container.innerHTML
}
const displayed = computed(() => matches.value.map(section => ({ ...section, html: highlighted(htmlById[section.id]) })))
async function jump(id: string) {
  activeId.value = id
  await nextTick()
  const target = reader.value?.querySelector<HTMLElement>(`#${id}`)
  target?.scrollIntoView({ behavior: 'auto', block: 'start' })
  target?.focus({ preventScroll: true })
}
function openChapter(id: string) {
  jump(matches.value.find(section => section.id === id || section.chapterId === id)?.id || id)
}
function openUpdate(id: string) {
  keyword.value = ''
  jump(id)
}
</script>

<template>
  <main class="manual-page">
    <header class="manual-header">
      <div class="manual-heading"><el-icon :size="25"><Reading /></el-icon><div><h1>使用手册</h1><p>智子HR招聘系统 · PC 端 · 更新于2026年11月4日</p></div></div>
      <el-input v-model="keyword" class="manual-search" clearable :prefix-icon="Search" placeholder="搜索功能、操作或常见问题" aria-label="搜索使用手册" @keyup.enter="matches.length && jump(matches[0].id)" />
    </header>
    <nav class="manual-updates" aria-label="本次手册更新">
      <strong>本次更新</strong><span>11月2日至4日：混合文件收录、内推信息、具体职位面试官、学校与专业筛选、会议抄送及重发、简历分享重发、状态展示与撤回限制；按下方入口查看操作步骤</span>
      <button v-for="section in updates" :key="section.id" @click="openUpdate(section.id)">{{ section.title }}</button>
    </nav>
    <div class="manual-layout">
      <nav class="manual-toc" aria-label="使用手册目录">
        <div class="manual-toc-title"><strong>目录</strong><span>{{ chapters.filter(chapter => chapter.level === 2).length }} 个章节</span></div>
        <div class="manual-toc-scroll">
          <div v-for="chapter in chapters" :key="chapter.id" class="manual-chapter">
            <button :class="{ active: activeId === chapter.id }" @click="openChapter(chapter.id)">{{ chapter.title }}</button>
            <button v-for="section in chapter.children" :key="section.id" class="manual-subsection" :class="{ active: activeId === section.id }" :aria-current="activeId === section.id ? 'location' : undefined" @click="jump(section.id)">{{ section.title }}</button>
          </div>
          <p v-if="!chapters.length" class="manual-toc-empty">没有匹配的章节</p>
        </div>
      </nav>
      <div ref="reader" class="manual-reader">
        <section v-if="query" class="manual-results" aria-label="搜索结果">
          <p role="status">找到 {{ matches.length }} 个匹配小节 <span>“{{ query }}”</span></p>
          <button v-for="section in matches" :key="section.id" @click="jump(section.id)"><strong>{{ section.title }}</strong><span>{{ searchExcerpt(section, query) || section.chapterTitle }}</span></button>
          <div v-if="!matches.length" class="manual-empty"><h2>未找到相关内容</h2><p>试试更短的关键词，例如“初筛”“退回”或“会议”。</p><el-button @click="keyword = ''">清空搜索</el-button></div>
        </section>
        <article v-for="section in displayed" :id="section.id" :key="section.id" class="manual-section" tabindex="-1" :aria-label="section.title">
          <h2 v-if="section.level <= 2">{{ section.title }}</h2><h3 v-else>{{ section.title }}</h3>
          <div class="manual-content" v-html="section.html" />
        </article>
        <p v-if="!query" class="manual-footer">操作以当前页面授权和业务状态为准；截图用于定位功能。</p>
      </div>
    </div>
  </main>
</template>

<style scoped>
.manual-page{display:flex;flex-direction:column;gap:20px;min-width:0;max-width:1600px;margin:0 auto;padding:24px;color:#323233}
.manual-updates{display:flex;align-items:center;flex-wrap:wrap;gap:10px 16px;padding:16px 20px;border:1px solid #dbe7fd;border-radius:10px;background:#f5f8ff;font-size:13px;line-height:1.7}.manual-updates>strong{color:#1951c1}.manual-updates>span{color:#52617a}.manual-updates>button{border:0;border-radius:4px;background:transparent;color:#1951c1;cursor:pointer;font:inherit;padding:4px}.manual-updates>button:hover{text-decoration:underline}.manual-updates>button:focus-visible{outline:2px solid #1951c1;outline-offset:2px}
.manual-header{position:sticky;top:0;z-index:4;display:flex;align-items:center;justify-content:space-between;gap:24px;padding:22px 26px;background:white;border:1px solid #e6e9ef;border-radius:12px}
.manual-heading{display:flex;align-items:center;gap:14px;color:#1951c1}.manual-heading h1{font-size:23px;margin:0 0 7px;font-weight:600;color:#262d3d}.manual-heading p{font-size:13px;color:#7b8494;margin:0}.manual-search{max-width:440px;--el-input-height:42px}
.manual-layout{display:grid;grid-template-columns:270px minmax(0,1fr);align-items:start;gap:20px}.manual-toc{position:sticky;top:140px;background:white;border:1px solid #e6e9ef;border-radius:12px;overflow:hidden}.manual-toc-title{display:flex;justify-content:space-between;padding:18px 20px;border-bottom:1px solid #edf0f5}.manual-toc-title span{font-size:12px;color:#8992a2}.manual-toc-scroll{max-height:calc(100vh - 260px);overflow:auto;padding:10px}.manual-chapter{margin-bottom:6px}.manual-chapter button{display:block;width:100%;border:0;background:transparent;text-align:left;padding:10px 12px;border-radius:6px;line-height:1.5;font-size:14px;color:#414d61;cursor:pointer;overflow-wrap:anywhere}.manual-chapter .manual-subsection{padding:7px 12px 7px 25px;font-size:12px;color:#6e788a}.manual-chapter button:hover,.manual-chapter button.active{background:#edf3ff;color:#1951c1}.manual-chapter button:focus-visible{outline:2px solid #1951c1}.manual-toc-empty{padding:12px;font-size:13px;color:#8992a2}
.manual-reader{min-width:0;background:white;border:1px solid #e6e9ef;border-radius:12px;padding:8px 32px 28px}.manual-section{scroll-margin-top:145px;padding-top:14px;outline:none}.manual-section:focus-visible{outline:2px solid #1951c1;outline-offset:4px}.manual-section h2{font-size:21px;margin:16px 0 20px;padding-bottom:16px;border-bottom:1px solid #edf0f5;color:#26364d}.manual-section h3{font-size:17px;margin:14px 0;color:#34445c}.manual-content{line-height:1.9;font-size:14px;overflow-wrap:anywhere;display:flow-root}.manual-content :deep(p){margin:10px 0 16px}.manual-content :deep(ul),.manual-content :deep(ol){padding-left:24px}.manual-content :deep(img){display:block;max-width:100%;height:auto;border:1px solid #e2e7ef;border-radius:8px;margin:18px auto}.manual-content :deep(table){display:block;width:100%;overflow-x:auto;border-collapse:collapse;margin:16px 0;font-size:13px}.manual-content :deep(th),.manual-content :deep(td){border:1px solid #e5e9f1;padding:10px 12px;min-width:100px;text-align:left;vertical-align:top}.manual-content :deep(th){background:#f5f7fa;color:#43516a}.manual-content :deep(code){background:#f2f4f8;padding:2px 5px;border-radius:4px;font-size:12px;white-space:pre-wrap}.manual-content :deep(pre){white-space:pre-wrap}.manual-content :deep(a){color:#1951c1}.manual-content :deep(mark){background:#fff0ad;color:#744b00;border-radius:2px;padding:1px 0}.manual-footer{font-size:12px;color:#8b94a2;margin-top:32px;padding-top:18px;border-top:1px solid #edf0f5}
.manual-results{padding:10px 0 18px;border-bottom:1px solid #edf0f5}.manual-results>p{font-size:14px;color:#52617a}.manual-results>p span{color:#1951c1}.manual-results>button{display:block;text-align:left;border:1px solid #e7edf8;background:#f8faff;padding:14px 16px;border-radius:8px;width:100%;margin:8px 0;cursor:pointer}.manual-results>button strong{display:block;color:#1951c1;font-size:14px;margin-bottom:6px}.manual-results>button span{display:block;color:#6e788a;font-size:12px;line-height:1.7;overflow-wrap:anywhere}.manual-empty{text-align:center;padding:42px 12px}.manual-empty p{color:#7b8494}
@media(max-width:1000px){.manual-page{padding:16px}.manual-layout{grid-template-columns:220px minmax(0,1fr);gap:14px}.manual-reader{padding:6px 20px 22px}.manual-header{padding:18px}.manual-heading h1{font-size:20px}}
@media(max-width:700px){.manual-page{padding:12px;gap:12px}.manual-header{flex-direction:column;align-items:stretch;gap:18px}.manual-search{max-width:none}.manual-layout{display:flex;flex-direction:column;gap:12px}.manual-toc{position:static;width:100%}.manual-toc-scroll{max-height:240px}.manual-reader{width:100%;box-sizing:border-box;padding:4px 16px 22px}.manual-section{scroll-margin-top:165px}.manual-section h2{font-size:19px}.manual-content{font-size:14px}.manual-content :deep(th),.manual-content :deep(td){min-width:110px;padding:8px}.manual-empty h2{font-size:18px}}
</style>
