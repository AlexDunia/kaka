import assert from 'node:assert/strict'
import axios from 'axios'
import { createRenderer, createSSRApp, h, nextTick, reactive, ssrContextKey } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createServer } from 'vite'

const server = await createServer({
  server: { middlewareMode: true, hmr: false },
  optimizeDeps: { noDiscovery: true, include: [] },
  appType: 'custom',
})
try {
  const api = (await server.ssrLoadModule('/src/api/axios.js')).default
  const { default: Field } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspacePromoterField.vue',
  )
  const { platformFor } = await server.ssrLoadModule(
    '/src/components/event-workspace/promotionModel.js',
  )
  assert.equal(platformFor({ label: 'Campus team', channel: 'instagram' }).key, 'instagram')
  assert.equal(platformFor({ label: 'WhatsApp' }).key, 'whatsapp')
  axios.defaults.adapter = async (config) => ({ config, status: 204, data: {} })
  const requests = []
  let failure = false,
    finish,
    hold = false
  api.defaults.adapter = async (config) => {
    requests.push(config)
    if (failure) throw { response: { status: 403 } }
    if (hold)
      await new Promise((resolve) => {
        finish = resolve
      })
    const data =
      config.method === 'get'
        ? {
            data: [
              {
                id: config.params.page,
                name: config.params.page === 1 ? 'First owner' : 'Second owner',
              },
            ],
            current_page: config.params.page,
            last_page: 2,
          }
        : { data: { id: config.method === 'post' ? 3 : 1, name: JSON.parse(config.data).name } }
    return { config, status: 200, data }
  }
  const props = reactive({ eventId: 31, modelValue: 1, current: { id: 1, name: 'First owner' } })
  const updates = []
  Field.render = () => null
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode() {},
    nextSibling() {},
    createElement: () => ({}),
    createText: () => ({}),
    setText() {},
    setElementText() {},
    patchProp() {},
  })
  let state
  const app = renderer.createApp({
    render: () =>
      h(Field, {
        ...props,
        'onUpdate:modelValue': (id) => {
          updates.push(id)
          props.modelValue = id
        },
      }),
  })
  app.provide(ssrContextKey, {})
  app.mixin({
    created() {
      if (this.$.type === Field) state = this.$.setupState
    },
  })
  app.mount({})
  await new Promise((resolve) => setTimeout(resolve, 0))
  assert.equal(requests.length, 1, 'opening the field makes one paginated read')
  assert.equal(requests[0].params.page, 1)
  await state.load(2)
  assert.equal(state.promoters.length, 2)
  state.name = 'New promoter'
  await state.save()
  assert.equal(updates.at(-1), 3)
  assert.equal(requests.at(-1).method, 'post')
  props.modelValue = 1
  await nextTick()
  state.renameSelected()
  state.name = 'Renamed owner'
  await state.save(true)
  assert.equal(updates.at(-1), 1, 'rename retains the stable identity')
  assert.match(requests.at(-1).url, /\/31\/promoters\/1$/)
  failure = true
  state.name = 'Unsaved name'
  await state.save()
  assert.equal(state.name, 'Unsaved name', 'a failed write preserves the draft')
  assert.match(state.error, /access/)
  failure = false
  state.name = 'Retry name'
  await state.save()
  assert.equal(state.error, '')
  hold = true
  const late = state.load(1)
  await new Promise((resolve) => setTimeout(resolve, 0))
  app.unmount()
  finish()
  await late
  assert.equal(state.promoters.length, 3, 'late responses cannot replace state after unmount')

  // Render the actual field template to check labels and escaped display names.
  hold = false
  const ssr = createSSRApp(Field, {
    eventId: 31,
    modelValue: 1,
    current: { id: 1, name: '<img src=x onerror=alert(1)>' },
  })
  const html = await renderToString(ssr)
  assert.match(html, /Promoter/)
  assert.match(html, /No promoter/)
  assert.match(html, /<label[\s\S]*?<select/)
  assert.doesNotMatch(html, /<img src=x/)
  console.log(
    'Promoter controls: pagination, create, stable rename, permission failure, retry, stale response and accessible escaped markup passed.',
  )
} finally {
  await server.close()
}
