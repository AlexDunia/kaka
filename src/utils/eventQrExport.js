const clamp = (value) => Math.min(1, Math.max(0, value))

export function qrFlyerLayout(width, height, position = { x: 1, y: 1 }, size = 0.22) {
  if (!Number.isInteger(width) || !Number.isInteger(height) || width < 1 || height < 1)
    throw new Error('Invalid flyer dimensions')
  // Keep the original pixels without allocating an unbounded browser bitmap.
  if (width > 8192 || height > 8192 || width * height > 32_000_000)
    throw new Error('Flyer exceeds export limits')
  if (
    !Number.isFinite(position?.x) ||
    !Number.isFinite(position?.y) ||
    !Number.isFinite(size) ||
    size < 0.1 ||
    size > 0.4
  )
    throw new Error('Invalid QR placement')
  const qrSize = Math.min(
    Math.min(width, height),
    Math.max(96, Math.round(Math.min(width, height) * size)),
  )
  return {
    width,
    height,
    qrSize,
    x: Math.round(clamp(position.x) * (width - qrSize)),
    y: Math.round(clamp(position.y) * (height - qrSize)),
  }
}

export function dragQrPosition(position, dx, dy, layout, displayWidth, displayHeight) {
  if (
    ![dx, dy, displayWidth, displayHeight].every(Number.isFinite) ||
    displayWidth <= 0 ||
    displayHeight <= 0
  )
    throw new Error('Invalid preview dimensions')
  return {
    x: clamp(
      position.x + (dx * layout.width) / displayWidth / Math.max(1, layout.width - layout.qrSize),
    ),
    y: clamp(
      position.y +
        (dy * layout.height) / displayHeight / Math.max(1, layout.height - layout.qrSize),
    ),
  }
}

export function drawQrExport(canvas, qrCanvas, image, { mode, position, size }) {
  if (mode !== 'qr' && mode !== 'flyer') throw new Error('Invalid export mode')
  if (mode === 'qr') {
    canvas.width = qrCanvas.width
    canvas.height = qrCanvas.height
    canvas.getContext('2d').drawImage(qrCanvas, 0, 0)
    return null
  }
  const layout = qrFlyerLayout(
    image.naturalWidth || image.width,
    image.naturalHeight || image.height,
    position,
    size,
  )
  canvas.width = layout.width
  canvas.height = layout.height
  const context = canvas.getContext('2d')
  context.drawImage(image, 0, 0, layout.width, layout.height)
  context.imageSmoothingEnabled = false
  // Keep the generator's white quiet zone when compositing over the flyer.
  context.drawImage(qrCanvas, layout.x, layout.y, layout.qrSize, layout.qrSize)
  return layout
}
