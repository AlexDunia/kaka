export async function prepareEventImage(file) {
  if (
    !['image/jpeg', 'image/png', 'image/gif', 'image/webp'].includes(file.type) ||
    file.size > 5 * 1024 * 1024
  )
    throw new Error('Choose a JPEG, PNG, GIF or WebP image up to 5 MB.')
  const bitmap = await createImageBitmap(file)
  try {
    if (bitmap.width * bitmap.height > 40_000_000)
      throw new Error('Choose an image with no more than 40 million pixels.')
    const scale = Math.min(1, 2400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    const context = canvas.getContext('2d')
    if (!context) throw new Error('We could not prepare this image. Please try another file.')
    context.fillStyle = '#ffffff'
    context.fillRect(0, 0, canvas.width, canvas.height)
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    let src = canvas.toDataURL('image/jpeg', 0.9)
    if (src.length > 6_990_000) src = canvas.toDataURL('image/jpeg', 0.8)
    if (src.length > 6_990_000) throw new Error('Choose a smaller image, up to 5 MB.')
    return src
  } finally {
    bitmap.close()
  }
}
