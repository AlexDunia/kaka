import assert from 'node:assert/strict'
import { createSSRApp, nextTick } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  appType: 'custom',
})
globalThis.window = { location: new URL('http://localhost:5174/'), open: () => null }
let imageFails = false
globalThis.Image = class {
  width = 1200
  height = 1200
  naturalWidth = 1200
  naturalHeight = 1200
  set src(value) {
    this.source = value
    queueMicrotask(() => (imageFails ? this.onerror() : this.onload()))
  }
}
globalThis.XMLSerializer = class {
  serializeToString() {
    return '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="1200" />'
  }
}
const downloads = []
globalThis.document = {
  createElement: () => ({
    click() {
      downloads.push(this)
    },
  }),
}
try {
  const { default: Sharing } = await server.ssrLoadModule('/src/components/EventSharing.vue')
  async function capture(flyer = false) {
    const app = createSSRApp(Sharing, {
      owner: true,
      eventId: 31,
      title: 'My event',
      cover: '/flyer.png',
      url: 'https://example.com/events/31',
    })
    let state
    app.mixin({
      created() {
        if (this.$.type.__name !== Sharing.__name) return
        state = this.$.setupState
        if (flyer) {
          state.exportMode = 'flyer'
          state.flyerImage = { naturalWidth: 2400, naturalHeight: 3000, src: '/flyer.png' }
        }
      },
    })
    return { html: await renderToString(app), state }
  }
  const standalone = await capture()
  assert.equal(standalone.state.exportMode, 'qr')
  assert.match(standalone.html, /Save QR code/)
  assert.doesNotMatch(standalone.html, /eight squares|event-qr-position/)
  const { html, state } = await capture(true)
  assert.match(html, /Hold. Drag. Place./)
  assert.match(html, /aria-label="Move QR code"/)
  assert.match(html, /2400 × 3000 pixels/)
  assert.match(html, /Save flyer with QR code/)
  assert.match(html, /type="range"/)
  state.preview = { getBoundingClientRect: () => ({ width: 480, height: 600 }) }
  const captures = new Set()
  const target = {
    focus() {},
    setPointerCapture: (id) => captures.add(id),
    hasPointerCapture: (id) => captures.has(id),
    releasePointerCapture: (id) => captures.delete(id),
  }
  const pointer = (x, y, extra = {}) => ({
    pointerId: 1,
    clientX: x,
    clientY: y,
    button: 0,
    currentTarget: target,
    preventDefault() {},
    ...extra,
  })
  state.qrPosition = { x: 0.2, y: 0.3 }
  state.startDrag(pointer(100, 100))
  assert.equal(state.dragging, true)
  assert.ok(captures.has(1))
  state.moveDrag(pointer(200, 250, { pointerId: 2 }))
  assert.deepEqual({ ...state.qrPosition }, { x: 0.2, y: 0.3 })
  state.moveDrag(pointer(200, 250))
  assert.ok(state.qrPosition.x > 0.2 && state.qrPosition.y > 0.3)
  state.moveDrag(pointer(10000, -10000))
  assert.deepEqual({ ...state.qrPosition }, { x: 1, y: 0 })
  state.finishDrag(pointer(10000, -10000, { type: 'pointerup' }))
  assert.equal(state.dragging, false)
  assert.equal(captures.size, 0)
  state.startDrag(pointer(100, 100))
  state.moveDrag(pointer(0, 200))
  state.finishDrag(pointer(0, 200, { type: 'pointercancel' }))
  assert.deepEqual(
    { ...state.qrPosition },
    { x: 1, y: 0 },
    'Cancelled touch restores the placement',
  )
  state.moveWithKeys({ key: 'ArrowDown', shiftKey: true, preventDefault() {} })
  assert.equal(state.qrPosition.y, 0.1)
  state.moveWithKeys({ key: 'ArrowLeft', shiftKey: false, preventDefault() {} })
  assert.equal(state.qrPosition.x, 0.99)
  const oldPosition = { ...state.qrPosition }
  state.qrSize = 0.4
  assert.deepEqual({ ...state.qrPosition }, oldPosition)
  assert.ok(state.layout.x + state.layout.qrSize <= 2400)
  assert.ok(state.layout.y + state.layout.qrSize <= 3000)
  const draws = []
  const exportSizes = []
  let failBlob = false
  state.qr = { querySelector: () => ({}) }
  state.canvas = {
    getContext: () => ({ drawImage: (...args) => draws.push(args) }),
    toBlob: (callback) => {
      exportSizes.push([state.canvas.width, state.canvas.height])
      callback(failBlob ? null : new Blob(['png'], { type: 'image/png' }))
    },
  }
  await state.savePoster()
  assert.equal(downloads.length, 1)
  assert.match(downloads[0].download, /Flyer - My event.png$/)
  assert.deepEqual(exportSizes[0], [2400, 3000])
  assert.equal(state.canvas.width, 1, 'Large working bitmap is released after exporting')
  assert.deepEqual(draws[1].slice(1), [
    state.layout.x,
    state.layout.y,
    state.layout.qrSize,
    state.layout.qrSize,
  ])
  failBlob = true
  await state.savePoster()
  assert.equal(downloads.length, 1, 'Failed exports never start a download')
  assert.match(state.posterMessage, /couldn't save/)
  assert.equal(state.posterExporting, false)
  failBlob = false
  await state.savePoster()
  assert.equal(downloads.length, 2, 'Failed exports can be retried')
  state.exportMode = 'qr'
  await state.savePoster()
  assert.deepEqual(exportSizes.at(-1), [1200, 1200])
  assert.match(downloads.at(-1).download, /QR - My event.png$/)
  await state.printPoster()
  assert.match(state.posterMessage, /Allow pop-ups/)
  state.exportMode = 'flyer'
  state.flyerImage = null
  imageFails = true
  await state.renderPoster()
  assert.equal(state.posterReady, false)
  assert.match(state.posterMessage, /couldn't open this flyer/)
  state.exportMode = 'qr'
  await state.renderPoster()
  assert.equal(state.posterReady, true, 'A failed flyer still allows QR-only saving')
  await nextTick()
  console.log(
    'PASS: editor choices, free dragging, pointer capture/cancellation, keyboard placement, resizing, full-resolution export, failures, retries and QR-only recovery',
  )
} finally {
  await server.close()
}
