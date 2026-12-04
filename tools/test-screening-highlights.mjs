import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import { createSSRApp, h } from 'vue'
import { renderToString } from 'vue/server-renderer'
import { parse, compileScript } from 'vue/compiler-sfc'
import ts from 'typescript'
const require = createRequire(import.meta.url)
for (const path of ['../src/views/recruitment/applications/ScreeningHighlights.vue', '../../hr-mobile/src/native/features/ScreeningHighlights.vue']) {
  const { descriptor } = parse(fs.readFileSync(new URL(path, import.meta.url), 'utf8'))
  const compiled = compileScript(descriptor, { id: 'screening-highlights-test', inlineTemplate: true })
  const js = ts.transpileModule(compiled.content, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText
  const mod = { exports: {} }
  new Function('require', 'exports', 'module', js)(require, mod.exports, mod)
  const render = records => renderToString(createSSRApp({ render: () => h(mod.exports.default, { records }) }))
  const screening = report => [{ kind: 'screen', report }]
  test(`${path}: displays the agent's concrete points in its order without dimension filtering`, async () => {
    const html = await render(screening({ dimensions: { professional: 70, practice: 70 },
      strengths: ['掌握SQL并有接口开发经历，符合后端技能要求', '能独立编写接口测试，符合质量要求'],
      gaps: ['仅有课程项目，未达到岗位三年交付经验要求']
    }))
    assert.match(html, /掌握SQL并有接口开发经历，符合后端技能要求.*能独立编写接口测试，符合质量要求/)
    assert.match(html, /仅有课程项目，未达到岗位三年交付经验要求/)
    assert.doesNotMatch(html, /专业能力|实践经验|70分/)
    const escaped = await render(screening({ strengths: ['<img src=x onerror=alert(1)>'], gaps: [] }))
    assert.doesNotMatch(escaped, /<img/)
    assert.match(escaped, /&lt;img/)
  })
  test(`${path}: retains at most two distinct nonblank points per group`, async () => {
    const html = await render(screening({ strengths: ['', null, ' 得分一 ', '得分一', '得分二', '第三条得分'], gaps: ['失分一', '失分二', '第三条失分'] }))
    assert.match(html, /得分一.*得分二/)
    assert.match(html, /失分一.*失分二/)
    assert.equal((html.match(/得分一/g) || []).length, 1)
    assert.doesNotMatch(html, /第三条/)
  })
  test(`${path}: old dimension reasons and previous reports never supply missing highlights`, async () => {
    for (const records of [undefined, [], screening({ dimensions: { professional: 100, practice: 0 }, dimensionReasons: { professional: '旧维度评价' } }), screening({ strengths: '格式错误', gaps: [null, 80, ' '] }), screening({ strengths: [], gaps: [] }), [{ kind: 'recommend', report: { strengths: ['推荐匹配点'], gaps: ['推荐差距'] } }], [{ kind: 'screen', state: 'pending' }, ...screening({ strengths: ['历史得分'], gaps: ['历史失分'] })]]) {
      const html = await render(records)
      assert.equal((html.match(/暂无评价/g) || []).length, 2)
      assert.doesNotMatch(html, /旧维度评价|历史得分|历史失分|推荐匹配点|推荐差距/)
    }
  })
}
