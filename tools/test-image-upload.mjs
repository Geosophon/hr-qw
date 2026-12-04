import { test } from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { File, resolveObjectURL } from 'node:buffer'
import ts from 'typescript'

// Deterministic canvas adapter tests selection, scaling and cleanup rules without native dependencies.
// Actual browser encoding is checked separately with the browser fixture.
function createCanvas(width, height) {
  const context = { fillRect() {}, fillText() {}, drawImage() {} }
  return {
    width, height, getContext: () => context,
    toBuffer(mime) {
      const bytes = Buffer.alloc(mime === 'image/png' ? 800 : 400)
      bytes.set(mime === 'image/png' ? [137, 80, 78, 71, 13, 10, 26, 10] : [255, 216, 255])
      bytes.writeUInt32BE(this.width, 8); bytes.writeUInt32BE(this.height, 12)
      return bytes
    },
    toBlob(callback, mime) { callback(new Blob([this.toBuffer(mime)], { type: mime })) },
  }
}
async function loadImage(bytes) {
  if (bytes.length < 16) throw new Error('image cannot be decoded')
  return { width: bytes.readUInt32BE(8), height: bytes.readUInt32BE(12) }
}
const source = fs.readFileSync(new URL('../src/domain/imageUpload.ts', import.meta.url), 'utf8')
const js = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText.replace('export async function', 'async function')
const groupsSource = fs.readFileSync(new URL('../src/views/recruitment/applications/offlineImageGroups.ts', import.meta.url), 'utf8')
const groupsJs = ts.transpileModule(groupsSource, { compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2020 } }).outputText
const { OFFLINE_IMAGE_OPTIONS, OFFLINE_UPLOAD_MAX_BYTES } = await import(`data:text/javascript;base64,${Buffer.from(groupsJs).toString('base64')}`)

function setup() {
  const canvases = [], encodings = []
  class BrowserImage {
    src = ''
    async decode() { this.native = await loadImage(Buffer.from(await resolveObjectURL(this.src).arrayBuffer())); this.naturalWidth = this.native.width; this.naturalHeight = this.native.height }
  }
  const document = { createElement: () => {
    const canvas = createCanvas(1, 1), getContext = canvas.getContext.bind(canvas), toBlob = canvas.toBlob.bind(canvas)
    const context = getContext('2d'), drawImage = context.drawImage.bind(context)
    context.drawImage = (image, ...args) => drawImage(image.native, ...args)
    canvas.getContext = () => context
    canvas.toBlob = (callback, type, quality) => { encodings.push({ width: canvas.width, height: canvas.height, type, quality }); toBlob(callback, type, quality) }
    canvases.push(canvas)
    return canvas
  } }
  const prepare = new Function('Image', 'document', 'File', `${js}\nreturn prepareUploadImage`)(BrowserImage, document, File)
  return { prepare, encodings, canvases }
}
function image(width, height, mime = 'image/png', padding = 0) {
  const canvas = createCanvas(width, height), c = canvas.getContext('2d')
  c.fillStyle = '#fff'; c.fillRect(0, 0, width, height)
  c.fillStyle = '#111'; c.font = '36px sans-serif'
  for (let y = 70; y < height; y += 65) c.fillText('Synthetic resume: education, experience, 19900000001', 30, y)
  return new File([canvas.toBuffer(mime, mime === 'image/jpeg' ? 60 : undefined), Buffer.alloc(padding)], mime === 'image/png' ? '简历.png' : '简历.jpg', { type: mime, lastModified: 123 })
}
test('every small PNG and JPEG gets an encoding attempt; compact same-size originals do not grow', async () => {
  for (const mime of ['image/png', 'image/jpeg']) {
    const app = setup(), file = image(600, 800, mime)
    const result = await app.prepare(file, OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS)
    assert.equal(app.encodings.length, 1)
    assert.ok(result.size <= file.size)
    const decoded = await loadImage(Buffer.from(await result.arrayBuffer()))
    assert.equal(decoded.width, 600); assert.equal(decoded.height, 800)
    assert.equal(result.lastModified, file.lastModified)
    assert.ok(app.canvases.every(canvas => canvas.width === 1 && canvas.height === 1))
  }
})
test('large portrait and landscape images preserve aspect ratio and reduce vision input dimensions', async () => {
  for (const [width, height] of [[2480, 3508], [3508, 2480], [2200, 2200], [900, 5000]]) {
    const app = setup(), file = image(width, height)
    const result = await app.prepare(file, OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS)
    const decoded = await loadImage(Buffer.from(await result.arrayBuffer()))
    assert.ok(decoded.width <= 2048 && decoded.height <= 2048)
    assert.ok(decoded.width * decoded.height <= 3000000)
    assert.ok(Math.abs(decoded.width / decoded.height - width / height) < 0.002)
    assert.ok(result.size <= 2 * 1024 * 1024)
    assert.notEqual(result, file)
  }
})
test('an image larger than 20MB is optimized before the upload size check', async () => {
  const app = setup(), file = image(1600, 2200, 'image/png', 21 * 1024 * 1024)
  assert.ok(file.size > OFFLINE_UPLOAD_MAX_BYTES)
  const result = await app.prepare(file, OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS)
  assert.ok(result.size <= 2 * 1024 * 1024)
  assert.ok(app.encodings.length >= 1)
})
test('default callers preserve the existing early return and PDF or Word files are never encoded', async () => {
  const app = setup(), file = image(600, 800)
  assert.equal(await app.prepare(file), file)
  for (const name of ['简历.pdf', '简历.doc', '简历.docx']) {
    const document = new File(['synthetic'], name)
    assert.equal(await app.prepare(document, OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS), document)
  }
  assert.deepEqual(app.encodings, [])
})
test('signature mismatches and unreadable images report failure instead of uploading the original', async () => {
  const app = setup()
  await assert.rejects(app.prepare(new File(['not a png'], '损坏.png'), OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS), /图片内容与扩展名不符/)
  await assert.rejects(app.prepare(new File([new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10])], '截断.png'), OFFLINE_UPLOAD_MAX_BYTES, OFFLINE_IMAGE_OPTIONS))
  assert.deepEqual(app.encodings, [])
})
