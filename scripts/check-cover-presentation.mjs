import assert from 'node:assert/strict'
import { normalizeEventProfile } from '../src/utils/eventProfile.js'
import {
  automaticCoverPresentation,
  coverImageStyle,
  coverOverflow,
  draggedCoverPresentation,
  normalizeCoverPresentation,
} from '../src/utils/coverPresentation.js'

assert.deepEqual(automaticCoverPresentation(800, 1200), { fit: 'contain', x: 50, y: 50 })
assert.equal(automaticCoverPresentation(1200, 800).fit, 'cover')
assert.equal(automaticCoverPresentation(800, 800).fit, 'contain')
assert.deepEqual(coverImageStyle(null), { objectFit: 'cover', objectPosition: '50% 50%' })
assert.deepEqual(coverImageStyle({ fit: 'contain', x: 0, y: 100 }), {
  objectFit: 'contain',
  objectPosition: '50% 50%',
})
assert.deepEqual(normalizeCoverPresentation({ fit: 'bad', x: -5, y: Infinity }), {
  fit: 'cover',
  x: 0,
  y: 50,
})
const portrait = coverOverflow(800, 1200, 400, 200)
assert.deepEqual(portrait, { x: 0, y: 400 })
assert.deepEqual(draggedCoverPresentation({ fit: 'cover', x: 50, y: 50 }, 80, 100, portrait), {
  fit: 'cover',
  x: 50,
  y: 25,
})
assert.deepEqual(draggedCoverPresentation({ x: 50, y: 50 }, 0, -1000, portrait), {
  fit: 'cover',
  x: 50,
  y: 100,
})
const wide = coverOverflow(1600, 400, 400, 200)
assert.deepEqual(wide, { x: 400, y: 0 })
assert.deepEqual(draggedCoverPresentation({ x: 50, y: 50 }, 100, 80, wide), {
  fit: 'cover',
  x: 25,
  y: 50,
})
assert.deepEqual(coverOverflow(1600, 800, 400, 200), { x: 0, y: 0 })
assert.deepEqual(coverOverflow(0, 0, 0, 0), { x: 0, y: 0 })
const publicEvent = normalizeEventProfile({
  main_image: 'https://example.com/poster.jpg',
  cover_presentation: { fit: 'cover', x: 30, y: 0 },
})
assert.deepEqual(publicEvent.coverStyle, { objectFit: 'cover', objectPosition: '30% 0%' })
assert.equal(
  normalizeEventProfile({}).coverStyle,
  undefined,
  'legacy public covers retain their styling',
)
console.log(
  'PASS automatic fit, legacy rendering, bounded positions, portrait/wide drag direction, crop axes and aspect matches',
)
