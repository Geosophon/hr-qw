import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFile} from 'node:fs/promises'
import {webcrypto} from 'node:crypto'
import ts from 'typescript'

const sources = [['PC', '../src/domain/rtcDevice.ts']]

function storage(initial) {
  const values = new Map(initial ? [['hr-rtc-device', initial]] : [])
  return {getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value)}
}
for (const [name, path] of sources) {
  const source = await readFile(new URL(path, import.meta.url), 'utf8')
  const output = ts.transpileModule(source, {compilerOptions: {module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022}}).outputText
  const {rtcDeviceId} = await import('data:text/javascript;base64,' + Buffer.from(output).toString('base64'))
  test(`${name}: HTTP without randomUUID creates secure UUIDs and preserves the device after reload`, () => {
    const httpCrypto = {getRandomValues: bytes => webcrypto.getRandomValues(bytes)}
    const session = storage()
    const id = rtcDeviceId(session, httpCrypto)
    assert.match(id, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/)
    assert.equal(rtcDeviceId(session, undefined), id)
    assert.notEqual(rtcDeviceId(storage(), httpCrypto), id)
  })
  test(`${name}: existing device does not call an unavailable random API`, () => {
    assert.equal(rtcDeviceId(storage('already-used-device'), {}), 'already-used-device')
  })
  test(`${name}: native UUID method retains its crypto receiver`, () => {
    const native = {randomUUID() {assert.equal(this, native); return '5817cb49-d76c-4cd3-a617-91b67b2d7261'}}
    assert.equal(rtcDeviceId(storage(), native), '5817cb49-d76c-4cd3-a617-91b67b2d7261')
  })
  test(`${name}: no insecure random fallback is used when secure randomness is unavailable`, () => {
    assert.throws(() => rtcDeviceId(storage(), {}), /安全随机数/)
  })
}
