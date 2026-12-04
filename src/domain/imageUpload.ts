export type UploadImageOptions = { maxDimension?: number; maxPixels?: number; targetBytes?: number; alwaysCompress?: boolean }

/** Normalize PNG/JPEG files; offline intake also bounds image dimensions for vision input. */
export async function prepareUploadImage(file: File, maxBytes = 10 * 1024 * 1024, options: UploadImageOptions = {}): Promise<File> {
  const extension = file.name.split('.').pop()?.toLowerCase()
  if (!['png', 'jpg', 'jpeg'].includes(extension || '')) return file
  if (file.size > 50 * 1024 * 1024) throw new Error('图片过大，无法自动处理，请选择50MB以内的图片')
  const signature = new Uint8Array(await file.slice(0, 8).arrayBuffer())
  const png = signature.length === 8 && [137, 80, 78, 71, 13, 10, 26, 10].every((value, i) => signature[i] === value)
  const jpeg = signature[0] === 255 && signature[1] === 216 && signature[2] === 255
  if ((extension === 'png' && !png) || (extension !== 'png' && !jpeg)) throw new Error('图片内容与扩展名不符，请选择完整的PNG或JPG图片')
  const url = URL.createObjectURL(file)
  const image = new Image()
  let workingCanvas: HTMLCanvasElement | undefined
  try {
    image.src = url
    await image.decode()
    const width = image.naturalWidth, height = image.naturalHeight
    if (!width || !height) throw new Error('图片无法读取')
    const maxDimension = options.maxDimension ?? 4096, maxPixels = options.maxPixels ?? 12000000
    const scale = Math.min(1, maxDimension / width, maxDimension / height, Math.sqrt(maxPixels / (width * height)))
    maxBytes = Math.min(maxBytes, options.targetBytes ?? maxBytes)
    if (!options.alwaysCompress && scale === 1 && file.size <= maxBytes) return file
    const canvas = document.createElement('canvas')
    workingCanvas = canvas
    const context = canvas.getContext('2d')
    if (!context) throw new Error('当前浏览器无法自动处理图片')
    let targetWidth = Math.max(1, Math.floor(width * scale))
    let targetHeight = Math.max(1, Math.floor(height * scale))
    const encode = (type: string, quality?: number) => new Promise<Blob>((resolve, reject) => {
      canvas.toBlob(blob => blob ? resolve(blob) : reject(new Error('图片压缩失败')), type, quality)
    })
    const result = (blob: Blob) => {
      // An already compact image still gets one encoding attempt, without growing the upload.
      if (options.alwaysCompress && targetWidth === width && targetHeight === height && file.size <= maxBytes && file.size <= blob.size) return file
      return new File([blob], blob.type === 'image/png' ? file.name : file.name.replace(/\.(png|jpe?g)$/i, '.jpg'), { type: blob.type, lastModified: file.lastModified })
    }
    for (let pass = 0; pass < 6; pass++) {
      canvas.width = targetWidth; canvas.height = targetHeight
      if (png) {
        context.drawImage(image, 0, 0, targetWidth, targetHeight)
        const blob = await encode('image/png')
        if (blob.size <= maxBytes) return result(blob)
      }
      context.fillStyle = '#ffffff'; context.fillRect(0, 0, targetWidth, targetHeight)
      context.drawImage(image, 0, 0, targetWidth, targetHeight)
      for (const quality of [0.92, 0.85, 0.78, 0.7, 0.6]) {
        const blob = await encode('image/jpeg', quality)
        if (blob.size <= maxBytes) return result(blob)
      }
      targetWidth = Math.max(1, Math.floor(targetWidth * 0.8))
      targetHeight = Math.max(1, Math.floor(targetHeight * 0.8))
    }
    throw new Error('图片自动压缩未完成，请重新选择图片')
  } catch (error) {
    if (error instanceof DOMException) throw new Error('图片无法读取，请确认PNG或JPG文件完整')
    throw error
  } finally {
    if (workingCanvas) { workingCanvas.width = 1; workingCanvas.height = 1 }
    image.src = ''
    URL.revokeObjectURL(url)
  }
}
