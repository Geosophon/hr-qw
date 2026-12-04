import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'

const source = fs.readFileSync(new URL('../src/service/device-entry.ts', import.meta.url), 'utf8')
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext } }).outputText
const { mobileEntryUrl } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString('base64')}`)
const pc = 'https://example.com/hr/hr-qw/'
const phone = 'Mozilla/5.0 (Linux; Android 14) MicroMessenger wxwork'

test('phones and tablets open mobile while desktop WeCom and browsers keep PC', () => {
  for (const ua of [phone, 'iPhone MicroMessenger wxwork', 'iPad', 'iPod', 'Windows Phone'])
    assert.equal(mobileEntryUrl(pc + '#/dashboard', ua), 'https://example.com/hr/hr-mobile/#/dashboard')
  for (const ua of ['Windows NT 10.0 wxwork', 'Macintosh Mac OS X wxwork', 'X11 Linux x86_64', ''])
    assert.equal(mobileEntryUrl(pc, ua), null)
  assert.equal(mobileEntryUrl(pc, 'Macintosh', 5), 'https://example.com/hr/hr-mobile/')
  assert.equal(mobileEntryUrl(pc, 'Windows NT 10.0', 10), null)
})
test('all notification pages retain route and exact identifiers across environments', () => {
  for (const suffix of ['', '-test']) for (const ending of ['', '/', '/index.html'])
    for (const route of ['/dashboard', '/my-interview/tasks', '/recruitment/appointments',
      '/recruitment/offers?offerId=9007199254740993', '/recruitment/applications?recordId=9007199254740993',
      '/login/wecom?redirect=%2Frecruitment%2Foffers%3FofferId%3D123']) {
      assert.equal(mobileEntryUrl(`https://example.com/hr/hr-qw${suffix}${ending}?from=notice#${route}`, phone),
        `https://example.com/hr/hr-mobile${suffix}/?from=notice#${route}`)
    }
})
test('OAuth callbacks stay with their original application and proof', () => {
  for (const query of ['code=c&state=s', 'state=s&error=denied', 'code=c', 'state=s']) {
    assert.equal(mobileEntryUrl(`${pc}?${query}#/login/wecom`, phone), null)
    assert.equal(mobileEntryUrl(`${pc}#/login/wecom?${query}`, phone), null)
  }
})
test('explicit same-host deployment path works without open redirects or loops', () => {
  assert.equal(mobileEntryUrl(pc + '#/my-interview/tasks', phone, 0, '/custom/mobile'),
    'https://example.com/custom/mobile/#/my-interview/tasks')
  for (const entry of ['https://evil.example/mobile', '//evil.example/mobile', 'javascript:alert(1)',
    'https://u:p@example.com/mobile', '/mobile?next=evil', '/mobile#/login', '/hr/hr-qw', '/hr/hr-qw/index.html'])
    assert.equal(mobileEntryUrl(pc, phone, 0, entry), null, entry)
  assert.equal(mobileEntryUrl('https://example.com/hr/hr-mobile/#/dashboard', phone), null)
  assert.equal(mobileEntryUrl('https://example.com/unknown/', phone), null)
  assert.equal(mobileEntryUrl('http://localhost:1238/hr/hr-qw-test/#/dashboard', phone, 0,
    'http://localhost:1240/hr/hr-mobile-test/'), 'http://localhost:1240/hr/hr-mobile-test/#/dashboard')
})

test('HTML bootstraps device selection before importing the PC app', async () => {
  assert.match(fs.readFileSync(new URL('../index.html', import.meta.url), 'utf8'), /src="\/src\/entry.ts"/)
  const entry = fs.readFileSync(new URL('../src/entry.ts', import.meta.url), 'utf8')
    .replace(/import \{ mobileEntryUrl \} from '.\/service\/device-entry'/, '')
    .replaceAll('import.meta.env', 'env')
    .replace("import('./main')", 'loadPc()')
  const run = new Function('mobileEntryUrl', 'location', 'navigator', 'env', 'loadPc', entry)
  for (const [ua, href, dev, expected] of [
    [phone, pc + '#/recruitment/offers?offerId=123', false, 'https://example.com/hr/hr-mobile/#/recruitment/offers?offerId=123'],
    ['Windows NT 10.0 wxwork', pc, false, null],
    [phone, pc + '?code=c&state=s#/login/wecom', false, null],
    [phone, 'http://localhost:1238/hr/hr-qw-test/#/dashboard', true, 'http://localhost:1240/hr/hr-mobile-test/#/dashboard'],
  ]) {
    let replaced, loaded = 0
    const url = new URL(href)
    run(mobileEntryUrl, { href, origin: url.origin, replace: target => { replaced = target } },
      { userAgent: ua, maxTouchPoints: 0 }, { DEV: dev, BASE_URL: '/hr/hr-qw-test/' }, () => { loaded++ })
    assert.equal(replaced ?? null, expected)
    assert.equal(loaded, expected ? 0 : 1)
  }
})
