<script setup>
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'
import { pngIconUrl } from '@/constants/pngIcons'
import EventPublishedDialog from '@/components/EventPublishedDialog.vue'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import {
  getEventShareLinks,
  createEventShareLink,
  updateEventShareLink,
} from '@/services/dashboardShareService'

import { useSlug } from '@/composables/useSlug'

import WorkspacePromoterField from './WorkspacePromoterField.vue'
import { operationsError } from '@/services/eventOperationsService'
import WorkspacePromotionSkeleton from './WorkspacePromotionSkeleton.vue'
import WorkspacePlatformIcon from './WorkspacePlatformIcon.vue'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import { platforms, platformFor, mergeShareLinks } from './promotionModel'

const props = defineProps({
  eventId: [Number, String],
  overview: Object,
})
const emit = defineEmits(['navigate', 'notify'])
const route = useRoute(),
  router = useRouter(),
  { generateSlug } = useSlug()
const event = computed(() => props.overview.event || {})
const links = ref([]),
  loading = ref(false),
  loadError = ref(''),
  phase = ref('choose'),
  linkError = ref('')
const pageSkeleton = loading
const selected = ref(platforms.slice(0, 6).map((p) => p.key)),
  ready = ref([])
const createDialog = ref(null),
  shareDialog = ref(null)
const shareRecord = ref(null),
  creating = ref(false)
const linksReady = ref(false)
const sources = computed(() =>
  [...links.value].sort((a, b) => Number(b.buyers || 0) - Number(a.buyers || 0)),
)
const topLink = computed(() =>
  Number(sources.value[0]?.buyers) > 0 ? sources.value[0].label : 'No buyers yet',
)
const highestConverting = computed(() => {
  const measured = links.value.filter(
    (link) => Number(link.unique_visitors) > 0 && Number(link.conversion_percent) > 0,
  )
  const highest = Math.max(0, ...measured.map((link) => Number(link.conversion_percent)))
  return measured.filter((link) => Number(link.conversion_percent) === highest)
})
const maxBuyers = computed(() => Math.max(1, ...links.value.map((l) => Number(l.buyers || 0))))
let disposed = false
const focusOrigins = new WeakMap()
function openDialog(dialog) {
  if (!dialog || dialog.open) return
  focusOrigins.set(dialog, document.activeElement)
  dialog.showModal()
}
function closed(e) {
  if (!linksReady.value) focusOrigins.get(e.target)?.focus?.()
}
function closeConfirmation() {
  linksReady.value = false
  nextTick(() => focusOrigins.get(createDialog.value)?.focus?.())
}
async function viewSharingLinks() {
  closeConfirmation()
  await nextTick()
  document.getElementById('rh33-share-heading')?.scrollIntoView({
    behavior: globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches
      ? 'instant'
      : 'smooth',
    block: 'start',
  })
}
function backdrop(e) {
  if (e.target === e.currentTarget) {
    const rect = e.currentTarget.getBoundingClientRect()
    if (
      e.clientX < rect.left ||
      e.clientX > rect.right ||
      e.clientY < rect.top ||
      e.clientY > rect.bottom
    )
      e.currentTarget.close()
  }
}
async function loadLinks() {
  if (loading.value) return
  loading.value = true
  loadError.value = ''
  try {
    const result = await getEventShareLinks(props.eventId)
    if (!disposed) links.value = mergeShareLinks([], result || [])
  } catch {
    if (!disposed) loadError.value = 'We couldn’t load your sharing links. Try again.'
  } finally {
    if (!disposed) loading.value = false
  }
}
onMounted(loadLinks)
onBeforeUnmount(() => {
  disposed = true
  ;[createDialog, shareDialog, ownerDialog].forEach((d) => d.value?.close())
})
const sourceUrl = (link) => {
  const url = new URL(
    router.resolve({
      name: 'event-details',
      params: { id: props.eventId, slug: generateSlug(event.value.title || 'event') },
    }).href,
    location.origin,
  )
  url.searchParams.set('src', link.source_code)
  return url.href
}
function openCreate() {
  phase.value = creating.value ? 'generating' : 'choose'
  linkError.value = ''
  openDialog(createDialog.value)
}
async function generateLinks() {
  if (creating.value) return
  if (!selected.value.length) {
    linkError.value = 'Choose at least one app for your sharing links.'
    return
  }
  if (loading.value || loadError.value) {
    linkError.value = 'Load your existing links before creating more. Try again.'
    return
  }
  creating.value = true
  phase.value = 'generating'
  linkError.value = ''
  ready.value = []
  const chosen = [...selected.value]
  try {
    // Paint the progress panel before a fast local preview response completes.
    await nextTick()
    const start = Date.now()
    for (const key of chosen) {
      if (disposed) return
      const platform = platforms.find((p) => p.key === key)
      let record = links.value.find((l) => platformFor(l).key === key)
      if (!record) {
        links.value = mergeShareLinks(
          links.value,
          await createEventShareLink(props.eventId, platform.label),
        )
        record = links.value.find((l) => platformFor(l).key === key)
        if (!record) throw new Error('Created link missing from response')
      }
      ready.value.push(record)
    }
    if (!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches)
      await new Promise((resolve) => setTimeout(resolve, Math.max(0, 920 - (Date.now() - start))))
    if (!disposed) {
      phase.value = 'ready'
      if (createDialog.value?.open) {
        linksReady.value = true
        createDialog.value.close()
      }
    }
  } catch {
    if (!disposed) {
      phase.value = 'choose'
      linkError.value =
        'We couldn’t create all your links. Saved links are listed on the page. Try again to create the rest.'
    }
  } finally {
    creating.value = false
  }
}
const copiedLinkMessage = () => 'Your link has been copied. You can share it anywhere.'
const linkText = (records) =>
  records.map((l) => `${l.label}\n  - ${sourceUrl(l)}`).join('\n\n\n') + '\n'
function downloadLinks(records = links.value) {
  const url = URL.createObjectURL(
    new Blob([linkText(records)], { type: 'text/plain;charset=utf-8' }),
  )
  const a = document.createElement('a')
  a.href = url
  a.download = `${generateSlug(event.value.title || 'event')}-social-links.txt`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
function openShare(link) {
  shareRecord.value = link
  openDialog(shareDialog.value)
}
const destinations = computed(() =>
  [
    ...new Set([
      platformFor(shareRecord.value || {}).key,
      'whatsapp',
      'instagram',
      'telegram',
      'facebook',
      'x',
      'linkedin',
      'email',
      'tiktok',
    ]),
  ]
    .filter((k) => k !== 'other')
    .map((key) => platforms.find((p) => p.key === key)),
)
const direct = ['whatsapp', 'telegram', 'facebook', 'x', 'linkedin', 'email']
function shareHref(key) {
  if (!shareRecord.value) return '#'
  const url = sourceUrl(shareRecord.value),
    title = event.value.title,
    text = `${title} — tickets: ${url}`
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(text)}`,
    telegram: `https://t.me/share/url?url=${encodeURIComponent(url)}&text=${encodeURIComponent(title)}`,
    facebook: `https://www.facebook.com/sharer/sharer.php?u=${encodeURIComponent(url)}`,
    x: `https://twitter.com/intent/tweet?text=${encodeURIComponent(title)}&url=${encodeURIComponent(url)}`,
    linkedin: `https://www.linkedin.com/sharing/share-offsite/?url=${encodeURIComponent(url)}`,
    email: `mailto:?subject=${encodeURIComponent(title)}&body=${encodeURIComponent(text)}`,
  }[key]
}
async function nativeShare() {
  try {
    await navigator.share({ title: event.value.title, url: sourceUrl(shareRecord.value) })
    shareDialog.value.close()
  } catch (err) {
    if (err.name !== 'AbortError')
      emit('notify', 'We couldn’t open device sharing. Copy the link and share it in your app.')
  }
}
const hasNativeShare = ref(false)
onMounted(() => {
  hasNativeShare.value = typeof navigator.share === 'function'
})
watch(
  () => [route.query.view, route.query.tab, route.query.screen],
  () => {
    linksReady.value = false
    ;[createDialog, shareDialog, ownerDialog].forEach((d) => d.value?.close())
  },
)
const ownerDialog = ref(null),
  ownerForm = ref(null),
  ownerSaving = ref(false),
  ownerError = ref('')
function editOwnership(link = null) {
  ownerForm.value = {
    id: link?.id || null,
    label: link?.label || '',
    channel: link?.channel || '',
    promoter_id: link?.promoter_id || null,
    promoter: link?.promoter || null,
  }
  ownerError.value = ''
  openDialog(ownerDialog.value)
}
async function saveOwnership() {
  if (ownerSaving.value) return
  ownerSaving.value = true
  ownerError.value = ''
  const eventId = props.eventId,
    form = { ...ownerForm.value }
  try {
    const payload = {
      label: form.label.trim(),
      channel: form.channel || null,
      promoter_id: form.promoter_id || null,
    }
    if (form.id) {
      const record = await updateEventShareLink(eventId, form.id, payload)
      if (!disposed && eventId === props.eventId)
        links.value = links.value.map((l) => (l.id === record.id ? { ...l, ...record } : l))
    } else {
      const records = await createEventShareLink(eventId, payload.label, payload)
      if (!disposed && eventId === props.eventId)
        links.value = mergeShareLinks(links.value, records)
    }
    if (!disposed) ownerDialog.value?.close()
  } catch (e) {
    if (!disposed) ownerError.value = operationsError(e)
  } finally {
    ownerSaving.value = false
  }
}
</script>

<template>
  <section
    class="rh-screen rh-promo-page rh33-page workspace-promote"
    data-route="promote"
    aria-label="Promote your event"
    @click.stop
    @submit.stop
    @keydown.stop
  >
    <Teleport to="body">
      <EventPublishedDialog
        v-if="linksReady"
        variant="social-links"
        :title="event.title"
        :copy-value="linkText(ready)"
        @close="closeConfirmation"
        @promote="viewSharingLinks"
        @view="downloadLinks(ready)"
      />
    </Teleport>
    <div
      id="rh-promo-panel-promotion"
      class="rh-promo-panel"
      role="tabpanel"
      aria-labelledby="rh-promo-tab-promotion"
    >
      <header class="rh33-intro">
        <span
          class="rh-promotion-hero-art"
          :class="{ 'rh-hero-art-bounce': !pageSkeleton }"
          :style="{ backgroundImage: `url(${pngIconUrl('megaphone')})` }"
          aria-hidden="true"
        />
        <div class="rh-promotion-hero-copy">
          <h1>
            <img class="rh-promotion-emoji" :src="pngIconUrl('megaphone')" alt="" />
            Bring more guests to your event
          </h1>
          <p>Create sharing links and help more guests find your event.</p>
        </div>
        <div class="rh-promotion-hero-action">
          <button class="rh-button rh-button-dark" type="button" @click="openCreate">
            Create sharing links
          </button>
          <button class="rh-button" type="button" @click="editOwnership()">
            Create another link
          </button>
        </div>
      </header>
      <WorkspacePromotionSkeleton v-if="pageSkeleton" variant="promote" body-only />
      <div v-show="!pageSkeleton" style="display: contents">
        <div
          v-if="links.length"
          class="rh35-quick rh-promotion-summary"
          aria-label="Promotion at a glance"
        >
          <article class="rh35-summary">
            <span
              ><img class="rh-promotion-emoji" :src="pngIconUrl('link')" alt="" />Your social
              links</span
            ><strong>{{ links.length }}</strong>
          </article>
          <article class="rh35-summary">
            <span
              ><img class="rh-promotion-emoji" :src="pngIconUrl('chart')" alt="" />Link with the
              most buyers</span
            ><strong class="rh36-top-platform">{{ topLink }}</strong>
          </article>
          <article class="rh35-summary">
            <span
              ><img class="rh-promotion-emoji" :src="pngIconUrl('chart')" alt="" />Your highest
              converting link</span
            >
            <strong>{{
              highestConverting.length
                ? highestConverting.map((link) => link.label).join(', ')
                : 'No tracked purchases yet'
            }}</strong>
            <small v-if="highestConverting.length"
              >{{ Number(highestConverting[0].conversion_percent) }}% of tracked visitors
              {{ event.ticket_mode === 'free' ? 'registered' : 'bought tickets' }}</small
            >
          </article>
        </div>
        <section class="rh33-section rh33-card" aria-labelledby="rh33-share-heading">
          <div class="rh33-card-pad">
            <header class="rh-sharing-header rh-card-heading rh-card-heading--inset">
              <div class="rh-sharing-header-copy">
                <h2 id="rh33-share-heading">
                  <img class="rh-promotion-emoji" :src="pngIconUrl('link')" alt="" />Your sharing
                  links
                </h2>
                <p class="rh-sharing-description">
                  Copy each link and share it on its matching app. Link labels don’t confirm which
                  app a guest used.
                </p>
                <p v-if="loading" class="rh-sharing-status" role="status">
                  Getting your sharing links...
                </p>
                <div v-else-if="loadError" class="promo-error" role="alert">
                  {{ loadError }}
                  <button class="rh33-action secondary" type="button" @click="loadLinks">
                    Try again
                  </button>
                </div>
                <p v-else-if="!links.length" class="rh-sharing-status" role="status">
                  You haven't created any sharing links yet.
                </p>
              </div>
              <div v-if="links.length" class="rh-sharing-tools">
                <button
                  class="rh33-action rh-sharing-icon-action"
                  type="button"
                  aria-label="Download sharing links"
                  title="Download sharing links"
                  @click="downloadLinks()"
                >
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    stroke-width="1.6"
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M12 3v12m-4-4 4 4 4-4M4 16v4h16v-4" />
                  </svg>
                </button>
              </div>
            </header>
            <div v-if="links.length" class="rh33-links-area rh-sharing-list-area">
              <div class="rh33-link-list">
                <div v-for="link in links" :key="link.source_code" class="rh33-link-entry">
                  <WorkspacePlatformIcon :platform="platformFor(link).key" />
                  <div>
                    <strong>{{ link.label }}</strong
                    ><small class="rh34-only"
                      >Share this link <strong>only</strong> on
                      <em class="rh36-social-name" :data-channel="platformFor(link).key">{{
                        link.label
                      }}</em
                      >.</small
                    >
                  </div>
                  <div class="rh33-link-actions">
                    <WorkspaceCopyButton
                      button-class="rh33-action secondary small rh-sharing-icon-action"
                      compact
                      line-icon
                      :value="sourceUrl(link)"
                      :success-message="copiedLinkMessage(link)"
                      :label="`Copy ${link.label} link`"
                      @notify="$emit('notify', $event)"
                    /><button
                      class="rh33-action tertiary small rh-sharing-icon-action"
                      type="button"
                      :aria-label="`Share ${link.label} link`"
                      :title="`Share ${link.label} link`"
                      @click="openShare(link)"
                    >
                      <svg
                        width="18"
                        height="18"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="1.6"
                        stroke-linecap="round"
                        stroke-linejoin="round"
                        aria-hidden="true"
                      >
                        <circle cx="18" cy="5" r="3" />
                        <circle cx="6" cy="12" r="3" />
                        <circle cx="18" cy="19" r="3" />
                        <path d="m8.6 10.5 6.8-4M8.6 13.5l6.8 4" />
                      </svg>
                    </button>
                    <button
                      class="rh33-action tertiary small"
                      type="button"
                      @click="editOwnership(link)"
                    >
                      Edit link
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>
        <section
          v-if="links.length"
          class="rh33-section rh-sharing-sources"
          aria-labelledby="rh33-sources-heading"
        >
          <div class="rh33-section-heading rh-card-heading rh-card-heading--plain">
            <div>
              <h2 id="rh33-sources-heading">
                <AuthenticatedEmoji name="link" />Which links bring more buyers?
              </h2>
              <p>See how your sharing links help people find your event and buy tickets.</p>
            </div>
          </div>
          <div class="rh35-source-results" aria-live="polite">
            <div v-for="link in links" :key="link.source_code" class="rh35-source-row">
              <WorkspacePlatformIcon :platform="platformFor(link).key" />
              <div class="rh35-source-body">
                <div class="rh35-source-top">
                  <strong>{{ link.label }}</strong
                  ><span>{{ Number(link.buyers || 0) }} buyers</span>
                </div>
                <div class="rh35-source-bar">
                  <span :style="{ width: `${(Number(link.buyers || 0) / maxBuyers) * 100}%` }" />
                </div>
                <small
                  >{{ Number(link.unique_visitors || 0) }} measured visitors ·
                  {{ Number(link.views || 0) }} recorded views</small
                >
              </div>
            </div>
          </div>
        </section>
      </div>
    </div>

    <dialog
      ref="createDialog"
      class="rh33-modal"
      aria-labelledby="rh33-create-title"
      @close="closed"
      @click="backdrop"
    >
      <div class="rh33-modal-header">
        <div>
          <h2 id="rh33-create-title"><AuthenticatedEmoji name="link" />Create social links</h2>
          <p>Choose the apps you want links for. Each link leads to your event page.</p>
        </div>
        <button
          class="rh33-close"
          type="button"
          aria-label="Close sharing links"
          @click="createDialog.close()"
        >
          <svg
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            style="vertical-align: middle"
          >
            <image :href="pngIconUrl('close')" width="24" height="24" />
          </svg>
        </button>
      </div>
      <div class="rh33-modal-body">
        <form v-if="phase === 'choose'" @submit.prevent="generateLinks">
          <p class="rh38-select-instruction">Choose the social apps you want links for.</p>
          <div class="rh33-platform-grid">
            <label v-for="platform in platforms.slice(0, 6)" :key="platform.key"
              ><WorkspacePlatformIcon :platform="platform.key" /><span>{{ platform.label }}</span
              ><input v-model="selected" type="checkbox" :value="platform.key"
            /></label>
          </div>
          <details class="rh33-more-platforms">
            <summary>More platforms</summary>
            <div class="rh33-platform-grid">
              <label v-for="platform in platforms.slice(6)" :key="platform.key"
                ><WorkspacePlatformIcon :platform="platform.key" /><span>{{ platform.label }}</span
                ><input v-model="selected" type="checkbox" :value="platform.key"
              /></label>
            </div>
          </details>
          <p v-if="linkError" class="promo-error" role="alert">{{ linkError }}</p>
          <div class="rh33-modal-actions">
            <button class="rh33-action" type="submit">Generate links</button
            ><button class="rh33-action secondary" type="button" @click="createDialog.close()">
              Cancel
            </button>
          </div>
        </form>
        <div
          v-else-if="phase === 'generating'"
          class="rh33-modal-progress"
          role="status"
          aria-live="polite"
        >
          <span class="rh33-spinner" aria-hidden="true" /><span>Generating your social links…</span>
          <WorkspacePromotionSkeleton variant="links" />
          <div class="rh34-creating-steps" aria-hidden="true">
            <span>Choose platforms</span><span>Create links</span><span>Ready to share</span>
          </div>
        </div>
      </div>
    </dialog>
    <dialog
      ref="shareDialog"
      class="rh33-modal"
      aria-labelledby="rh33-share-title"
      @close="closed"
      @click="backdrop"
    >
      <div class="rh33-modal-header">
        <div>
          <h2 id="rh33-share-title"><AuthenticatedEmoji name="link" />Share this link</h2>
          <p>Choose an app to share this link, or copy it to share yourself.</p>
        </div>
        <button
          class="rh33-close"
          type="button"
          aria-label="Close share options"
          @click="shareDialog.close()"
        >
          <svg
            width="1em"
            height="1em"
            viewBox="0 0 24 24"
            aria-hidden="true"
            focusable="false"
            style="vertical-align: middle"
          >
            <image :href="pngIconUrl('close')" width="24" height="24" />
          </svg>
        </button>
      </div>
      <div class="rh33-modal-body">
        <div class="rh33-destination-grid">
          <button v-if="hasNativeShare" class="rh33-destination" type="button" @click="nativeShare">
            Share with your device</button
          ><template v-for="platform in destinations" :key="platform.key"
            ><a
              v-if="direct.includes(platform.key)"
              class="rh33-destination"
              :href="shareHref(platform.key)"
              target="_blank"
              rel="noopener noreferrer"
              ><WorkspacePlatformIcon :platform="platform.key" /><span>{{
                platform.label
              }}</span></a
            >
            <div v-else class="rh33-destination">
              <WorkspacePlatformIcon :platform="platform.key" /><WorkspaceCopyButton
                button-class="promo-destination-copy"
                compact
                :text="`Copy for ${platform.label}`"
                :value="shareRecord ? sourceUrl(shareRecord) : ''"
                :success-message="copiedLinkMessage(shareRecord)"
                :label="`Copy for ${platform.label}`"
                @notify="$emit('notify', $event)"
              /></div
          ></template>
        </div>
        <p class="rh33-share-footnote">
          Instagram, TikTok and some other apps may need you to paste the link. We’ll copy it for
          you.
        </p>
        <p v-if="shareRecord" class="promo-selectable-link">{{ sourceUrl(shareRecord) }}</p>
        <div class="rh33-modal-actions">
          <WorkspaceCopyButton
            button-class="rh33-action secondary"
            compact
            text="Copy link"
            :value="shareRecord ? sourceUrl(shareRecord) : ''"
            :success-message="copiedLinkMessage(shareRecord)"
            label="Copy link"
            @notify="$emit('notify', $event)"
          />
        </div>
      </div>
    </dialog>
    <dialog
      ref="ownerDialog"
      class="rh33-modal"
      aria-labelledby="rh-promoter-link-title"
      @close="closed"
      @click="!ownerSaving && backdrop($event)"
      @cancel="ownerSaving && $event.preventDefault()"
    >
      <form v-if="ownerForm" @submit.prevent="saveOwnership">
        <div class="rh33-modal-header">
          <h2 id="rh-promoter-link-title">
            {{ ownerForm.id ? 'Edit sharing link' : 'Create another link' }}
          </h2>
        </div>
        <div class="rh33-modal-body">
          <label class="rh-field"
            ><span>Link name</span
            ><input
              v-model="ownerForm.label"
              required
              minlength="2"
              maxlength="60"
              :disabled="ownerSaving"
          /></label>
          <label class="rh-field"
            ><span>Assigned app <em>Optional</em></span
            ><select v-model="ownerForm.channel" :disabled="ownerSaving">
              <option value="">No assigned app</option>
              <option v-for="p in platforms" :key="p.key" :value="p.key">{{ p.label }}</option>
              <option value="other">Other</option></select
            ><small>This is a label. The link can be shared anywhere.</small></label
          >
          <WorkspacePromoterField
            :event-id="eventId"
            :disabled="ownerSaving"
            v-model="ownerForm.promoter_id"
            :current="ownerForm.promoter"
          />
          <p v-if="ownerError" role="alert">{{ ownerError }}</p>
          <div class="rh33-modal-actions">
            <button
              class="rh-button"
              type="button"
              :disabled="ownerSaving"
              @click="ownerDialog.close()"
            >
              Cancel</button
            ><button class="rh-button rh-button-dark" :disabled="ownerSaving">
              {{ ownerSaving ? 'Saving…' : 'Save link' }}
            </button>
          </div>
        </div>
      </form>
    </dialog>
  </section>
</template>
