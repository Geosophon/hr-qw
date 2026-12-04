import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source = fs.readFileSync(new URL('../src/views/recruitment/applications/offlineImageGroups.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { newGroup, applySuggestion, movePage } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
const page = key => ({ key, file: { name: `${key}.png` }, preview: `blob:${key}` })
test('one explicit selection is one resume, suggestions retain original pages and suggested order', () => {
  const a = page('a'), b = page('b'), c = page('c'), d = page('d')
  const explicit = newGroup([a, b, c, d], 'images')
  assert.equal(explicit.pages.length, 4)
  const suggestion = { groups: [{ pageKeys: ['c', 'a'], label: '甲', reason: '内容衔接' }, { pageKeys: ['b'], label: '乙', reason: '单页' }], unassigned: ['d'] }
  const result = applySuggestion([explicit], suggestion)
  assert.deepEqual(result.map(group => group.pages.map(page => page.key)), [['c', 'a'], ['b'], ['d']])
  assert.equal(result[0].pages[0], c)
  assert.equal(result[2].kind, 'unassigned')
  assert.equal(explicit.pages.length, 4)
})
test('previously collected groups and standalone documents are preserved', () => {
  const collected = { ...newGroup([page('old')], 'images'), id: '9223372036854775806', state: '已收录' }
  const pdf = newGroup([{ key: 'pdf', file: { name: 'resume.pdf' } }], 'document')
  const pending = newGroup([page('a'), page('b')], 'images')
  const result = applySuggestion([collected, pdf, pending], { groups: [{ pageKeys: ['b', 'a'], label: '合成', reason: '连续' }], unassigned: [] })
  assert.equal(result[0], collected); assert.equal(result[1], pdf)
  assert.deepEqual(result[2].pages.map(page => page.key), ['b', 'a'])
})
test('missing duplicate unknown or empty groups fail before replacing human groups', () => {
  const pending = newGroup([page('a'), page('b')], 'images')
  for (const keys of [['a'], ['a', 'a'], ['a', 'x'], []]) assert.throws(() => applySuggestion([pending], { groups: [{ pageKeys: keys, label: 'bad', reason: '' }], unassigned: [] }))
  assert.throws(() => applySuggestion([pending], { groups: [{ pageKeys: ['a', 'b'], label: 'bad', reason: '' }], unassigned: ['a'] }))
  assert.deepEqual(pending.pages.map(page => page.key), ['a', 'b'])
})
test('dragging within a group inserts at either side without losing pages or changing the input', () => {
  const a = page('a'), b = page('b'), c = page('c'), d = page('d')
  const group = { ...newGroup([a, b, c, d], 'images'), reason: '原始页序' }, groups = [group]
  for (const [key, boundary, expected] of [
    ['a', 3, ['b', 'c', 'a', 'd']], ['d', 1, ['a', 'd', 'b', 'c']],
    ['b', 0, ['b', 'a', 'c', 'd']], ['b', 4, ['a', 'c', 'd', 'b']],
  ]) {
    const result = movePage(groups, group.key, key, group.key, boundary)
    assert.deepEqual(result[0].pages.map(page => page.key), expected)
    assert.equal(result[0].reason, undefined)
    assert.equal(result[0].pages.find(page => page.key === 'a'), a)
  }
  assert.equal(movePage(groups, group.key, 'b', group.key, 1), groups)
  assert.equal(movePage(groups, group.key, 'b', group.key, 2), groups)
  assert.deepEqual(group.pages, [a, b, c, d])
  assert.equal(group.reason, '原始页序')
})
test('cross-group dragging inserts at the chosen position and removes an emptied source', () => {
  const a = page('a'), source = { ...newGroup([a], 'images'), reason: '来源分组' }
  const target = { ...newGroup([page('b'), page('c')], 'images'), reason: '目标分组' }
  const other = { ...newGroup([page('d')], 'images'), reason: '保持原样' }, groups = [source, target, other]
  const result = movePage(groups, source.key, 'a', target.key, 1)
  assert.deepEqual(result.map(group => group.pages.map(page => page.key)), [['b', 'a', 'c'], ['d']])
  assert.equal(result[0].pages[1], a)
  assert.equal(result[0].reason, undefined)
  assert.equal(result[1], other)
  assert.deepEqual(source.pages, [a])
  assert.deepEqual(movePage(groups, source.key, 'a', target.key)[0].pages.map(page => page.key), ['b', 'c', 'a'])
})
test('dragging supports the unassigned group in either direction', () => {
  const source = newGroup([page('a'), page('b')], 'images'), target = newGroup([page('c')], 'unassigned')
  const result = movePage([source, target], source.key, 'a', target.key, 0)
  assert.deepEqual(result.map(group => group.pages.map(page => page.key)), [['b'], ['a', 'c']])
  assert.equal(result[1].kind, 'unassigned')
  const back = movePage(result, target.key, 'c', source.key, 0)
  assert.deepEqual(back.map(group => group.pages.map(page => page.key)), [['c', 'b'], ['a']])
  assert.equal(back.flatMap(group => group.pages).length, 3)
})
test('locked groups, stale pages and invalid boundaries cannot be changed by dragging', () => {
  const source = newGroup([page('a')], 'images'), target = newGroup([page('b')], 'images')
  for (const [from, to] of [
    [{ ...source, id: 'collected' }, target], [source, { ...target, id: 'collected' }],
  ]) {
    const groups = [from, to]
    assert.equal(movePage(groups, from.key, 'a', to.key, 0), groups)
  }
  const groups = [source, target]
  for (const index of [-1, 2, 0.5, NaN]) assert.equal(movePage(groups, source.key, 'a', target.key, index), groups)
  assert.equal(movePage(groups, source.key, 'missing', target.key), groups)
  assert.equal(movePage(groups, 'missing', 'a', target.key), groups)
  assert.equal(movePage(groups, source.key, 'a', 'missing'), groups)
})

test('documents and images can merge, reorder and split without losing files or group settings', () => {
  const pdf={key:'pdf',file:{name:'resume.pdf'}}, word={key:'word',file:{name:'resume.docx'}}
  const first={...newGroup([pdf], 'document'),jobId:'job-1'}, second=newGroup([word,page('a')],'document')
  const merged=movePage([first,second],first.key,'pdf',second.key,1)
  assert.deepEqual(merged[0].pages.map(p=>p.key),['word','pdf','a'])
  assert.equal(merged[0].kind,'document')
  const reordered=movePage(merged,second.key,'a',second.key,0)
  assert.deepEqual(reordered[0].pages.map(p=>p.key),['a','word','pdf'])
  const target=newGroup([], 'images')
  const split=movePage([...reordered,target],second.key,'a',target.key)
  assert.deepEqual(split.map(g=>g.kind),['document','images'])
  const suggestion=applySuggestion(split,{groups:[{pageKeys:['a'],label:'图',reason:''}],unassigned:[]})
  assert.equal(suggestion[0],split[0])
})
