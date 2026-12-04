type RandomSource = Pick<Crypto, 'getRandomValues'> & Partial<Pick<Crypto, 'randomUUID'>>

/** Keep the same device across reloads, including HTTP browsers without randomUUID. */
export function rtcDeviceId(storage: Pick<Storage, 'getItem' | 'setItem'> = sessionStorage, random: RandomSource = globalThis.crypto): string {
  const saved = storage.getItem('hr-rtc-device')
  if (saved) return saved
  let id: string
  if (typeof random?.randomUUID === 'function') id = random.randomUUID()
  else {
    if (typeof random?.getRandomValues !== 'function') throw new Error('当前浏览器不支持安全随机数，请更新浏览器后重试')
    const bytes = random.getRandomValues(new Uint8Array(16))
    bytes[6] = (bytes[6] & 0x0f) | 0x40
    bytes[8] = (bytes[8] & 0x3f) | 0x80
    const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('')
    id = `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
  }
  storage.setItem('hr-rtc-device', id)
  return id
}
