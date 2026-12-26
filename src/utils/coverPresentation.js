const coordinate = (value) => {
  const number = Number(value)
  return Number.isFinite(number) ? Math.max(0, Math.min(100, number)) : 50
}

export const normalizeCoverPresentation = (value) => ({
  fit: value?.fit === 'contain' ? 'contain' : 'cover',
  x: coordinate(value?.x ?? 50),
  y: coordinate(value?.y ?? 50),
})

export const coverImageStyle = (value) => {
  const { fit, x, y } = normalizeCoverPresentation(value)
  return { objectFit: fit, objectPosition: fit === 'contain' ? '50% 50%' : `${x}% ${y}%` }
}

export const automaticCoverPresentation = (width, height) => ({
  fit: height >= width ? 'contain' : 'cover',
  x: 50,
  y: 50,
})

export function coverOverflow(width, height, frameWidth, frameHeight) {
  if (![width, height, frameWidth, frameHeight].every((value) => value > 0)) return { x: 0, y: 0 }
  const scale = Math.max(frameWidth / width, frameHeight / height)
  return {
    x: Math.max(0, width * scale - frameWidth),
    y: Math.max(0, height * scale - frameHeight),
  }
}

export const draggedCoverPresentation = (start, dx, dy, overflow) => ({
  fit: 'cover',
  x: overflow.x > 1 ? coordinate(start.x - (dx / overflow.x) * 100) : start.x,
  y: overflow.y > 1 ? coordinate(start.y - (dy / overflow.y) * 100) : start.y,
})
