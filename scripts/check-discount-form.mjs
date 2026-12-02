import assert from 'node:assert/strict'
import { createServer } from 'vite'
import { createRenderer, createSSRApp, nextTick, ssrContextKey } from 'vue'
import { renderToString } from '@vue/server-renderer'
import { createMemoryHistory, createRouter } from 'vue-router'
import axios from 'axios'

const server = await createServer({ server: { middlewareMode: true } })
globalThis.document = { activeElement: null, body: { style: { overflow: '' } } }
try {
  const { isDiscountWorkspace, discountDestination } = await server.ssrLoadModule(
    '/src/components/event-workspace/discountRoutes.js',
  )
  assert.equal(isDiscountWorkspace('share', {}), false)
  assert.equal(isDiscountWorkspace('share', { tab: 'discounts' }), true)
  assert.equal(isDiscountWorkspace('promo', {}), true)
  for (const screen of ['create-discount', 'edit-discount', 'discount']) {
    assert.equal(isDiscountWorkspace('share', { tab: 'discounts', screen }), true)
    assert.deepEqual(discountDestination({ view: 'promo', screen, code: 'SAVE15' }, true), {
      view: 'share',
      tab: 'discounts',
      screen,
      code: 'SAVE15',
    })
  }
  assert.deepEqual(discountDestination({ view: 'promo' }, true), {
    view: 'share',
    tab: 'discounts',
  })
  assert.deepEqual(discountDestination({ view: 'promo' }, false), {
    view: 'share',
    tab: 'discounts',
  })
  assert.deepEqual(
    discountDestination({ view: 'purchase', order: 'BOOK1', returnDiscount: 'SAVE15' }),
    { view: 'purchase', order: 'BOOK1', returnDiscount: 'SAVE15' },
  )
  const { discountToApi, discountFromApi } = await server.ssrLoadModule(
    '/src/components/event-workspace/discountFormat.js',
  )
  const fixed = {
    code: ' save ',
    name: ' Offer ',
    partner: '',
    type: 'fixed',
    value: 12.5,
    limit: 20,
    active: true,
    start: '2030-01-01',
    end: '2030-01-01',
    eligible: ['17'],
  }
  const payload = discountToApi(fixed)
  assert.equal(payload.value, 1250)
  assert.deepEqual(payload.ticket_type_ids, [17])
  assert.equal(payload.code, 'SAVE')
  assert.equal(payload.ends_at, '2030-01-01T23:59:59Z')
  assert.equal(discountFromApi({ ...payload, id: 3 }).value, 12.5)
  assert.equal(
    discountToApi({ ...fixed, eligible: ['all'], type: 'percent', value: 15 }).ticket_type_ids,
    null,
  )

  const api = (await server.ssrLoadModule('/src/api/axios.js')).default
  const { default: Form } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceDiscountForm.vue',
  )
  const previewRouter = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/:pathMatch(.*)*', component: { render: () => null } }],
  })
  await previewRouter.push('/dashboard/events/30?view=promo&screen=create-discount')
  const preview = createSSRApp(Form, { eventId: 30, overview: { ticket_types: [] }, codes: [] })
  preview.use(previewRouter)
  const markup = await renderToString(preview)
  assert.match(markup, /^<dialog[^>]*aria-labelledby="rh-discount-form-title"/)
  assert.match(markup, /Code details/)
  assert.match(markup, /Tickets and uses/)
  assert.match(markup, /Close discount code form/)
  // Exercise the component's real setup and save handlers without a browser DOM.
  Form.render = () => null
  const renderer = createRenderer({
    createComment: () => ({}),
    insert() {},
    remove() {},
    parentNode() {},
    nextSibling() {},
    createElement: () => ({ showModal() {} }),
    createText: () => ({}),
    setText() {},
    setElementText() {},
    patchProp() {},
  })
  const router = createRouter({
    history: createMemoryHistory(),
    routes: [{ path: '/dashboard/events/:id', component: { render: () => null } }],
  })
  await router.push('/dashboard/events/30?view=promo&screen=create-discount')
  await router.isReady()
  const events = []
  const app = renderer.createApp(Form, {
    eventId: 30,
    overview: { ticket_types: [{ id: 17, name: 'General' }] },
    codes: [],
    onNavigate: (event) => events.push(['navigate', event]),
    onNotify: (event) => events.push(['notify', event]),
  })
  app.use(router)
  app.provide(ssrContextKey, {})
  app.mount({})
  assert.equal(document.body.style.overflow, 'hidden')
  const state = app._instance.setupState
  await nextTick()
  state.chooseTickets('17', true)
  state.chooseTickets('18', true)
  assert.deepEqual(
    [...state.offer.eligible],
    ['17', '18'],
    'multiple ticket types must remain selected',
  )
  state.chooseTickets('17', false)
  assert.deepEqual([...state.offer.eligible], ['18'])
  state.chooseTickets('18', false)
  assert.deepEqual(
    [...state.offer.eligible],
    [],
    'clearing the last ticket must not silently select all',
  )
  state.chooseTickets('all', true)
  let posts = 0
  let finish
  axios.defaults.adapter = async (config) => ({
    data: {},
    status: 204,
    statusText: 'OK',
    headers: {},
    config,
  })
  api.defaults.adapter = async (config) => {
    posts++
    assert.equal(config.url, '/event-operations/30/discounts')
    assert.equal(JSON.parse(config.data).value, 15)
    await new Promise((resolve) => {
      finish = resolve
    })
    return { data: { data: { id: 9 } }, status: 201, statusText: 'Created', headers: {}, config }
  }
  await state.saveDiscount()
  assert.equal(posts, 0, 'invalid form must not call API')
  assert.ok(state.error)
  Object.assign(state.offer, { name: 'Friends', code: 'friends15', value: 15, limit: 100 })
  const saving = state.saveDiscount()
  await state.saveDiscount()
  while (!finish) await new Promise((resolve) => setImmediate(resolve))
  assert.equal(posts, 1, 'double submission must produce one request')
  finish()
  await saving
  assert.equal(events.filter(([type]) => type === 'navigate').length, 1)
  assert.equal(state.saving, false)
  for (const status of [403, 422, 500]) {
    events.length = 0
    api.defaults.adapter = async () => {
      throw {
        response: {
          status,
          data: { errors: status === 422 ? { code: ['This code already exists.'] } : {} },
        },
      }
    }
    await state.saveDiscount()
    assert.ok(state.error)
    assert.equal(state.offer.name, 'Friends', 'failed saves must preserve the draft')
    assert.equal(events.length, 0, 'failed saves must not announce success or navigate')
    assert.equal(state.saving, false, 'failed saves must allow retry')
  }
  app.unmount()
  assert.equal(document.body.style.overflow, '')
  console.log(
    'PASS: money and date contracts, invalid input, successful save, duplicate submission, permission/validation/server failures, and retry recovery.',
  )
} finally {
  await server.close()
}
