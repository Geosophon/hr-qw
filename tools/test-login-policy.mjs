import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import ts from 'typescript'
const source = fs.readFileSync(new URL('../src/service/login-policy.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { loginMode, safeLoginTarget, oauthParameters, parseLoginAttempt, wecomQrCallback, wecomQrUrl } = await import(`data:text/javascript;base64,${Buffer.from(js).toString('base64')}`)
for (const environment of ['development', 'test', 'production', 'unknown', '']) {
  for (const ua of ['Mozilla/5.0 Chrome/140', 'Mozilla/5.0 wxwork/4.1', 'Mozilla/5.0 MicroMessenger/8.0', 'Mozilla/5.0 WXWork/5.0 Windows']) {
    for (const code of [null, '002005008', '002005008 ', 'invalid']) {
      test(`entry ${environment || 'empty'} ${ua} ${code}`, () => {
        const prod = !['development', 'test'].includes(environment)
        const expected = /wxwork/i.test(ua) ? 'wecom' : prod && code === '002005008' ? 'password' : prod ? 'qr' : 'password'
        assert.equal(loginMode(environment, ua, code), expected)
      })
    }
  }
}
test('callback parameters support both URL query positions and reject conflicts', () => {
  assert.deepEqual(oauthParameters('https://example.com/hr/?code=a&state=s#/login/wecom'), { code: 'a', state: 's', error: '' })
  assert.deepEqual(oauthParameters('https://example.com/hr/#/login/wecom?code=a&state=s'), { code: 'a', state: 's', error: '' })
  assert.throws(() => oauthParameters('https://example.com/?state=a#/login?state=b'))
})
test('embedded login accepts only the same application callback and pending state', () => {
  const callback = 'https://example.com/hr/#/login/wecom'
  const valid = `${callback}?state=state1&code=once`
  assert.deepEqual(wecomQrCallback(valid, callback, 'state1'), { state: 'state1', code: 'once', error: '' })
  assert.deepEqual(wecomQrCallback('https://example.com/hr/?state=state1&code=once#/login/wecom', callback, 'state1'), { state: 'state1', code: 'once', error: '' })
  for (const value of [undefined, {}, 'javascript:alert(1)', valid.replace('example.com', 'evil.com'), valid.replace('/hr/', '/other/'), valid.replace('/login/wecom', '/dashboard'), valid.replace('state1', 'other'), `${callback}?state=state1`, `https://example.com/hr/?state=other${valid.slice(valid.indexOf('#'))}`]) {
    assert.equal(wecomQrCallback(value, callback, 'state1'), undefined)
  }
})
test('direct QR iframe keeps authorization and handshake parameters without SDK version telemetry', () => {
  const callback = 'https://example.com/hr/#/login/wecom'
  for (const endpoint of ['https://open.weixin.qq.com/connect/oauth2/authorize', 'https://open.work.weixin.qq.com/wwopen/sso/qrConnect']) {
    const source = new URL(endpoint)
    const authorization = { appid: 'ww-corp', agentid: '1000049', redirect_uri: callback, state: 'refresh-state' }
    for (const [key, value] of Object.entries({ ...authorization, version: '1.2.7' })) source.searchParams.set(key, value)
    const frame = new URL(wecomQrUrl(source.href))
    assert.equal(frame.origin, 'https://open.work.weixin.qq.com')
    assert.equal(frame.pathname, '/wwopen/sso/qrConnect')
    assert.deepEqual(Object.fromEntries(frame.searchParams), { ...authorization, lang: 'zh', login_type: 'jssdk' })
  }
})
test('redirect rejects external URLs, backslashes, controls and login loops', () => {
  for (const value of ['//evil.com', 'https://evil.com', '/\\evil.com', '/login/wecom', '/switch', '/\n/evil.com', null]) assert.equal(safeLoginTarget(value), '/dashboard')
  assert.equal(safeLoginTarget('/recruitment/applications?id=123'), '/recruitment/applications?id=123')
})
test('proof is required and malformed or expired storage fails closed', () => {
  for (const value of [null, 'bad json', '{}', '{"proof":"x","expiresAt":10}', '{"proof":"","expiresAt":1000}']) assert.equal(parseLoginAttempt(value, 20), undefined)
  assert.deepEqual(parseLoginAttempt(JSON.stringify({ proof: 'p', expiresAt: 21, target: '//evil.com' }), 20), { proof: 'p', expiresAt: 21, target: '/dashboard' })
})
