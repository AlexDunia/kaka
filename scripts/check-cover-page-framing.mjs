import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { createServer } from 'vite'

const tempRoot = path.resolve('tmp')
await mkdir(tempRoot, { recursive: true })
const taskDirectory = await mkdtemp(path.join(tempRoot, 'cover-page-check-'))
const profile = path.join(taskDirectory, 'chrome')
await mkdir(profile)
const fixture = `<!doctype html><html><head><meta name="viewport" content="width=device-width,initial-scale=1"></head><body data-rh-page="event-page"><div id="app"></div><script type="module">
import {createApp,ref,h,nextTick} from 'vue'
import CoverImageEditor from '/src/components/CoverImageEditor.vue'
import EventCover from '/src/components/EventCover.vue'
import '/src/styles/base.css'
import '/src/styles/theme.css'
import '/src/styles/design-tokens.css'
import '/src/styles/design-system.css'
import '/src/styles/event-profile.css'
import '/src/styles/event-profile-mobile.css'
document.documentElement.className='light'
const canvas=document.createElement('canvas');canvas.width=600;canvas.height=1200
const ctx=canvas.getContext('2d');ctx.fillStyle='#193152';ctx.fillRect(0,0,600,1200);ctx.fillStyle='#ec2877';ctx.fillRect(0,0,600,260)
ctx.fillStyle='white';ctx.font='bold 48px sans-serif';ctx.fillText('NEW YEAR',30,120)
window.coverState=ref({fit:'cover',x:50,y:0})
window.coverSource=ref(canvas.toDataURL('image/png'))
createApp({render(){return h('div',{class:'event-profile','data-route':'event-page'},[
h('div',{class:'editor-check',style:'width:340px;max-width:100%'},[h(CoverImageEditor,{src:coverSource.value,modelValue:coverState.value,'onUpdate:modelValue':v=>coverState.value=v})]),
h('div',{class:'ep-container ep-hero-container'},[h('section',{class:'ep-system-hero'},[
h('div',{class:'ep-system-hero-copy'},[h('h1','Test event'),h('p','Saved cover framing')]),
h('div',{class:['ep-system-hero-cover',{'ep-system-hero-cover--framed':!!coverState.value}]},[h(EventCover,{src:coverSource.value,presentation:coverState.value,alt:'Test poster'})])
])])
])}}).mount('#app')
await nextTick();window.ready=true
window.changeSource=async(w,h)=>{canvas.width=w;canvas.height=h;ctx.fillStyle='#ec2877';ctx.fillRect(0,0,w,h);coverSource.value=canvas.toDataURL('image/png');await nextTick()}
</script></body></html>`
await writeFile(path.join(taskDirectory, 'index.html'), fixture)
const server = await createServer({ server: { host: '127.0.0.1', port: 0, hmr: false } })
let chrome, socket, send
const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms))
try {
  await server.listen()
  chrome = spawn(
    process.env.CHROME_BIN || 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    [
      '--headless=new',
      '--remote-debugging-port=0',
      `--user-data-dir=${profile}`,
      '--no-first-run',
      'about:blank',
    ],
    { windowsHide: true, stdio: 'ignore' },
  )
  let launchError
  chrome.on('error', (error) => {
    launchError = error
  })
  let port
  for (let i = 0; i < 100; i++) {
    if (launchError) throw launchError
    try {
      port = Number(
        (await readFile(path.join(profile, 'DevToolsActivePort'), 'utf8')).split('\n')[0],
      )
    } catch {
      // Chrome writes its debugging port after startup.
    }
    if (port) break
    await pause(100)
  }
  assert.ok(port, 'Chrome started')
  const pages = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  socket = new WebSocket(pages.find((page) => page.type === 'page').webSocketDebuggerUrl)
  await new Promise((resolve) => socket.addEventListener('open', resolve, { once: true }))
  const pending = new Map()
  let id = 0
  const exceptions = []
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data)
    if (message.id) {
      const request = pending.get(message.id)
      pending.delete(message.id)
      if (message.error) request.reject(new Error(JSON.stringify(message.error)))
      else request.resolve(message.result)
    } else if (message.method === 'Runtime.exceptionThrown')
      exceptions.push(message.params.exceptionDetails.text)
  }
  send = (method, params = {}) =>
    new Promise((resolve, reject) => {
      const key = ++id
      pending.set(key, { resolve, reject })
      socket.send(JSON.stringify({ id: key, method, params }))
    })
  const evaluate = async (expression) => {
    const result = await send('Runtime.evaluate', {
      expression,
      awaitPromise: true,
      returnByValue: true,
    })
    if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails))
    return result.result.value
  }
  const waitFor = async (expression) => {
    for (let i = 0; i < 100; i++) {
      if (await evaluate(expression)) return
      await pause(100)
    }
    throw new Error(`Timed out: ${expression}`)
  }
  await send('Runtime.enable')
  await send('Page.enable')
  const url = `${server.resolvedUrls.local[0]}${path.relative(process.cwd(), path.join(taskDirectory, 'index.html')).split(path.sep).join('/')}`
  await send('Page.navigate', { url })
  await waitFor(
    'window.ready && [...document.querySelectorAll("img")].every(i=>i.complete && i.naturalWidth)',
  )
  for (const [imageWidth, imageHeight] of [
    [600, 1200],
    [2000, 500],
  ]) {
    await evaluate(`changeSource(${imageWidth},${imageHeight})`)
    await waitFor(`[...document.querySelectorAll('img')].every(i=>i.naturalWidth===${imageWidth})`)
    for (const width of [1366, 900, 768, 390, 320]) {
      await send('Emulation.setDeviceMetricsOverride', {
        width,
        height: 900,
        deviceScaleFactor: 1,
        mobile: width < 900,
      })
      await pause(120)
      for (const mode of [
        { fit: 'cover', x: 0, y: 0 },
        { fit: 'cover', x: 30, y: 65 },
        { fit: 'cover', x: 100, y: 100 },
        { fit: 'contain', x: 10, y: 90 },
      ]) {
        await evaluate(`coverState.value=${JSON.stringify(mode)}`)
        await pause(30)
        const geometry = await evaluate(
          `(()=>{return ['.cover-editor-frame','.ep-system-hero-cover'].map(s=>{const f=document.querySelector(s),i=f.querySelector('img'),b=f.getBoundingClientRect(),ib=i.getBoundingClientRect(),style=getComputedStyle(i);const scale=style.objectFit==='contain'?Math.min(ib.width/i.naturalWidth,ib.height/i.naturalHeight):Math.max(ib.width/i.naturalWidth,ib.height/i.naturalHeight);const [x,y]=style.objectPosition.split(' ').map(parseFloat);return {ratio:b.width/b.height,fit:style.objectFit,pos:style.objectPosition,fillX:ib.width/b.width,fillY:ib.height/b.height,crop:[(i.naturalWidth*scale-ib.width)*x/100/scale,(i.naturalHeight*scale-ib.height)*y/100/scale,ib.width/scale,ib.height/scale]}})})()`,
        )
        const [preview, published] = geometry
        assert.ok(
          Math.abs(published.ratio - preview.ratio) < 0.003,
          `Same frame proportions at ${width}px`,
        )
        assert.equal(published.fit, preview.fit)
        assert.equal(published.pos, preview.pos)
        assert.ok(
          Math.abs(published.fillX - 1) < 0.001 && Math.abs(published.fillY - 1) < 0.001,
          'Public image fills its positioning box',
        )
        preview.crop.forEach((coordinate, index) =>
          assert.ok(
            Math.abs(coordinate - published.crop[index]) < 1,
            `Same visible image region at ${width}px: ${JSON.stringify(geometry)}`,
          ),
        )
      }
    }
  }
  await evaluate('coverState.value=null')
  await pause(100)
  assert.equal(
    await evaluate(
      `document.querySelector('.ep-system-hero-cover').classList.contains('ep-system-hero-cover--framed')`,
    ),
    false,
    'Legacy covers keep their existing layout',
  )
  assert.deepEqual(exceptions, [])
  console.log(
    'PASS preview and event-page framing match for portrait/wide images, Fit/Fill, top/middle/bottom positions and five desktop/mobile widths; legacy covers remain unchanged.',
  )
} finally {
  if (send && socket?.readyState === WebSocket.OPEN)
    await Promise.race([send('Browser.close').catch(() => {}), pause(1000)])
  socket?.close()
  chrome?.kill()
  await server.close()
  assert.ok(
    taskDirectory.startsWith(tempRoot + path.sep),
    'Temporary directory stays within the workspace test folder',
  )
  await rm(taskDirectory, { recursive: true, force: true, maxRetries: 5, retryDelay: 150 })
}
