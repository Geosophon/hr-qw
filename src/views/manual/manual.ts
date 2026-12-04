import { MarkdownManager } from '@tiptap/markdown'

const markdown = new MarkdownManager({ extensions: [] }).instance
export interface ManualSection {
  id: string
  title: string
  chapterId: string
  chapterTitle: string
  level: number
  source: string
  text: string
}

/** Keep maintenance/source references in the document, outside the reader. */
export function readManual(source: string): ManualSection[] {
  const sections: ManualSection[] = []
  let chapterId = 'manual-intro', chapterTitle = '阅读说明'
  for (const token of markdown.lexer(source)) {
    if (token.type === 'heading' && token.depth <= 3) {
      if (token.depth === 2 && token.text.startsWith('十九 ')) break
      const id = token.depth === 1 ? 'manual-intro' : `manual-section-${sections.length}`
      if (token.depth <= 2) { chapterId = id; chapterTitle = token.text }
      sections.push({ id, title: token.depth === 1 ? '阅读说明' : token.text,
        chapterId, chapterTitle, level: token.depth, source: '', text: '' })
    } else if (sections.length) {
      sections[sections.length - 1].source += token.raw
    }
  }
  for (const section of sections) {
    section.text = section.source.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/[*`#|>\[\]]/g, '').replace(/\s+/g, ' ').trim()
  }
  return sections
}

export function searchManual(sections: ManualSection[], keyword: string): ManualSection[] {
  const query = keyword.trim().toLocaleLowerCase()
  if (!query) return sections
  return sections.filter(section => `${section.chapterTitle} ${section.title} ${section.text}`.toLocaleLowerCase().includes(query))
}

export function searchExcerpt(section: ManualSection, keyword: string): string {
  const index = section.text.toLocaleLowerCase().indexOf(keyword.trim().toLocaleLowerCase())
  const start = Math.max(0, index - 36)
  return `${start ? '…' : ''}${section.text.slice(start, start + 150)}${section.text.length > start + 150 ? '…' : ''}`
}

/** Resolve only bundled screenshots; local source-file references are plain text in the app. */
export function renderSection(source: string, images: Record<string, string>): string {
  const renderer = new markdown.Renderer()
  renderer.image = ({ href, text }) => {
    const url = images[href]
    return url ? `<img src="${escapeAttribute(url)}" alt="${escapeAttribute(text)}" loading="lazy" />` : escapeAttribute(text)
  }
  renderer.link = ({ href, tokens }) => {
    const label = markdown.Parser.parseInline(tokens)
    return /^https:\/\//i.test(href)
      ? `<a href="${escapeAttribute(href)}" target="_blank" rel="noopener noreferrer">${label}</a>` : label
  }
  return markdown.parse(source, { renderer, async: false }) as string
}

function escapeAttribute(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
}
