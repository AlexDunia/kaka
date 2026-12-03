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

  const { default: Caption } = await server.ssrLoadModule(
    '/src/components/event-workspace/WorkspaceDiscountCaption.vue',
  )
  const { default: PublishedDialog } = await server.ssrLoadModule(
    '/src/components/EventPublishedDialog.vue',
  )
  const dialogHtml = await renderToString(
    createSSRApp(PublishedDialog, {
      variant: 'discount',
      title: 'Rush Hour Showcase',
      image: '/cover.jpg',
      url: 'https://example.com/event',
    }),
  )
  assert.match(dialogHtml, /discount-confirmation/)
  assert.doesNotMatch(dialogHtml, /<figcaption/)
  assert.match(dialogHtml, /<svg[^>]*width="16"/)
  assert.match(dialogHtml, /Close discount code confirmation/)
  assert.match(dialogHtml, /Copy link/)
  assert.match(dialogHtml, /Done/)
  assert.match(dialogHtml, /Congratulations/)

  const dateCases = [
    ['', '', '', true],
    ['2026-12-10', '', 'from 10 December 2026', true],
    ['', '2026-12-20', 'until 20 December 2026', false],
    ['2026-12-10', '2026-12-20', 'from 10 to 20 December 2026', false],
    ['2026-12-10', '2026-12-10', 'on 10 December 2026', false],
    ['2026-11-10', '2026-12-20', 'from 10 November to 20 December 2026', false],
    ['2026-12-10', '2027-01-20', 'from 10 December 2026 to 20 January 2027', false],
  ]
  const ticketCases = [
    [['all'], 'all tickets'],
    [['2'], 'VIP tickets'],
    [['1', '2'], 'General Admission and VIP tickets'],
  ]
  for (const partner of ['', 'Sydney Talker']) {
    for (const [start, end, dates, noEnd] of dateCases) {
      for (const [eligible, selection] of ticketCases) {
        for (const limit of [1, 100]) {
          const html = await renderToString(
            createSSRApp(Caption, {
              discount: { code: 'LLK', partner, value: 50, start, end, eligible, limit },
              eventName: 'Rush Hour Showcase',
              tickets: [
                { key: '1', label: 'General Admission' },
                { key: '2', label: 'VIP' },
              ],
            }),
          )
          const text = html
            .replace(/<span class="caption-paragraph"/g, ' <span class="caption-paragraph"')
            .replace(/<!--.*?-->/g, '')
            .replace(/<[^>]+>/g, '')
            .replace(/\s+/g, ' ')
            .trim()
          const expected = `You created discount code LLK for Rush Hour Showcase${partner ? ` with ${partner}` : ''}. Guests get 50% off ${selection}${dates ? ` ${dates}` : ''}. Only ${limit} ${limit === 1 ? 'order' : 'orders'} can use this code.${noEnd ? ' There\u2019s no end date.' : ''}`
          assert.equal(text, expected)
          assert.match(html, /class="caption-pink caption-semibold"[^>]*>LLK/)
          assert.match(html, /<strong[^>]*>Rush Hour Showcase/)
          assert.match(html, /class="caption-pink caption-semibold"[^>]*>50% off/)
          assert.match(
            html,
            new RegExp(`<strong[^>]*>${limit} ${limit === 1 ? 'order' : 'orders'}`),
          )
        }
      }
    }
  }
  const escaped = await renderToString(
    createSSRApp(Caption, {
      discount: { code: '<script>', partner: '<img>', value: 50, eligible: ['all'], limit: 1 },
      eventName: '<b>Event</b>',
      tickets: [],
    }),
  )
  assert.doesNotMatch(escaped, /<script>|<img>|<b>Event/)
  console.log('PASS: 84 caption combinations, emphasis markup, and escaped dynamic values.')

  const { validateDiscount } = await server.ssrLoadModule(
    '/src/components/event-workspace/promotionModel.js',
  )
  const validOffer = {
    name: 'Friends',
    code: 'SAVE15',
    value: 15,
    type: 'percent',
    limit: 100,
    eligible: ['all'],
    used: 0,
  }
  assert.match(
    validateDiscount({ ...validOffer, start: '2030-01-02', end: '2030-01-01' }, []),
    /on or after/,
  )
  assert.match(validateDiscount({ ...validOffer, end: '2000-01-01' }, []), /today or later/)
  assert.match(validateDiscount({ ...validOffer, start: '2030-02-30' }, []), /valid date/)
  assert.equal(validateDiscount({ ...validOffer, start: '2030-01-02', end: '2030-01-02' }, []), '')
  assert.equal(
    validateDiscount({ ...validOffer, start: '2000-01-01', end: '2000-01-02' }, [], 'SAVE15'),
    '',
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
  assert.match(markup, /<section[^>]*aria-labelledby="rh35-header-title"/)
  assert.doesNotMatch(markup, /<dialog[^>]*rh-discount-form-page/)
  assert.match(markup, /Create discount code/)
  assert.doesNotMatch(markup, /Code details/)
  assert.match(markup, /Tickets and uses/)
  assert.doesNotMatch(markup, /rh-discount-dialog-head|rh-discount-back/)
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
  assert.equal(document.body.style.overflow, '')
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
  let sounds = 0
  globalThis.window = {
    AudioContext: class {
      state = 'running'
      currentTime = 0
      destination = {}
      resume() {
        return Promise.resolve()
      }
      close() {
        return Promise.resolve()
      }
      createOscillator() {
        return {
          frequency: { setValueAtTime() {} },
          connect() {},
          disconnect() {},
          start() {
            sounds++
          },
          stop() {},
        }
      }
      createGain() {
        return {
          gain: {
            setValueAtTime() {},
            linearRampToValueAtTime() {},
            exponentialRampToValueAtTime() {},
          },
          connect() {},
          disconnect() {},
        }
      }
    },
  }
  let spinnerOpen = false
  state.savingDialog = {
    showModal() {
      spinnerOpen = true
    },
    close() {
      spinnerOpen = false
    },
  }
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
  assert.equal(spinnerOpen, true, 'show the spinner while saving')
  assert.equal(sounds, 0, 'never announce success before the server confirms')
  finish()
  await saving
  assert.equal(events.length, 0, 'success waits for confirmation dismissal')
  assert.equal(state.created.code, 'FRIENDS15')
  assert.equal(spinnerOpen, false)
  assert.equal(sounds, 1, 'play one confirmation sound after success')
  await state.saveDiscount()
  assert.equal(posts, 1, 'confirmed code must not be submitted again')
  state.closeEditor()
  assert.equal(events.filter(([type]) => type === 'navigate').length, 1)
  state.created = null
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
    assert.equal(sounds, 1, 'failed saves must not play a success sound')
    assert.equal(spinnerOpen, false, 'failure releases the saving overlay')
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
