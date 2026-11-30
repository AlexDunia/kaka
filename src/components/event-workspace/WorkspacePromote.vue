<script setup>
import { pngIconUrl } from '@/constants/pngIcons'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { getEventShareLinks, createEventShareLink } from '@/services/dashboardShareService'

import { useSlug } from '@/composables/useSlug'

import WorkspacePromotionSkeleton from './WorkspacePromotionSkeleton.vue'
import { useMinimumLoading } from '@/composables/useMinimumLoading'
import WorkspacePlatformIcon from './WorkspacePlatformIcon.vue'
import WorkspaceCopyButton from './WorkspaceCopyButton.vue'
import { platforms, platformFor, story, mergeShareLinks } from './promotionModel'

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
const pageSkeleton = useMinimumLoading(loading)
const selected = ref(platforms.slice(0, 6).map((p) => p.key)),
  ready = ref([])
const createDialog = ref(null),
  shareDialog = ref(null),
  storyDialog = ref(null),
  storyStep = ref(0),
  storyNext = ref(null)
const shareRecord = ref(null),
  creating = ref(false)
const sources = computed(() =>
  [...links.value].sort((a, b) => Number(b.buyers || 0) - Number(a.buyers || 0)),
)
const topLink = computed(() =>
  Number(sources.value[0]?.buyers) > 0 ? sources.value[0].label : 'No buyers yet',
)
const maxBuyers = computed(() => Math.max(1, ...links.value.map((l) => Number(l.buyers || 0))))
let disposed = false
const focusOrigins = new WeakMap()
function openDialog(dialog) {
  if (!dialog || dialog.open) return
  focusOrigins.set(dialog, document.activeElement)
  dialog.showModal()
}
function closed(e) {
  focusOrigins.get(e.target)?.focus?.()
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
  ;[createDialog, shareDialog, storyDialog].forEach((d) => d.value?.close())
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
    if (!disposed) phase.value = 'ready'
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
function openStory() {
  storyStep.value = 0
  openDialog(storyDialog.value)
  nextTick(() => storyNext.value?.focus())
}
function nextStory() {
  if (storyStep.value < 3) storyStep.value++
  else {
    storyDialog.value.close()
    openCreate()
  }
}
watch(
  () => [route.query.view, route.query.tab, route.query.screen],
  () => {
    ;[createDialog, shareDialog, storyDialog].forEach((d) => d.value?.close())
  },
)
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
    <WorkspacePromotionSkeleton v-if="pageSkeleton" variant="promote" />
    <div
      v-show="!pageSkeleton"
      id="rh-promo-panel-promotion"
      class="rh-promo-panel"
      role="tabpanel"
      aria-labelledby="rh-promo-tab-promotion"
    >
      <header class="rh33-intro">
        <h1>
          You can bring more people to <strong>{{ event.title }}</strong
          >.
        </h1>
      </header>
      <div v-if="links.length" class="rh35-quick" aria-label="Promotion at a glance">
        <article class="rh35-summary">
          <span>Social links</span><strong>{{ links.length }}</strong>
        </article>
        <article class="rh35-summary">
          <span>Top social link</span><strong class="rh36-top-platform">{{ topLink }}</strong>
        </article>
      </div>
      <section class="rh33-section rh33-card" aria-labelledby="rh33-share-heading">
        <div class="rh33-card-pad">
          <div class="rh33-share-layout">
            <div class="rh33-main-copy">
              <div class="rh33-section-heading">
                <div>
                  <h2 id="rh33-share-heading">See sales from social media.</h2>
                  <p>
                    Create a link for each app. See which brings buyers once live tracking is
                    available.
                  </p>
                </div>
              </div>
              <div class="rh-story-actions">
                <button class="rh33-action secondary" type="button" @click="openStory">
                  See how it works</button
                ><button
                  class="rh33-action"
                  type="button"
                  :disabled="loading || !!loadError"
                  @click="openCreate"
                  :aria-busy="loading"
                >
                  {{ links.length ? 'Add sharing links' : 'Create sharing links' }}
                </button>
              </div>
              <p v-if="loading" class="rh33-status" role="status">Getting your sharing links…</p>
              <div v-else-if="loadError" class="promo-error" role="alert">
                {{ loadError }}
                <button class="rh33-action secondary" type="button" @click="loadLinks">
                  Try again
                </button>
              </div>
              <p v-else class="rh33-status" role="status">
                {{
                  links.length
                    ? `${links.length} sharing link${links.length === 1 ? '' : 's'} ready`
                    : 'You haven’t created any sharing links yet.'
                }}
              </p>
            </div>
          </div>
          <div v-if="links.length" class="rh33-links-area">
            <div class="rh33-links-head">
              <div>
                <h3>Your social links</h3>
                <p class="rh38-share-reminder">
                  Copy a link and share it with your audience. Each link helps you see where buyers
                  find your event.
                </p>
              </div>
              <div class="rh33-tool-row">
                <WorkspaceCopyButton
                  button-class="rh33-tool-copy"
                  compact
                  text="Copy all"
                  :value="linkText(links)"
                  label="Copy all sharing links"
                  @notify="$emit('notify', $event)"
                /><button type="button" @click="downloadLinks()">Download links</button>
              </div>
            </div>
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
                    button-class="rh33-action secondary small"
                    compact
                    text="Copy"
                    :value="sourceUrl(link)"
                    :label="`Copy ${link.label} link`"
                    @notify="$emit('notify', $event)"
                  /><button
                    class="rh33-action tertiary small"
                    type="button"
                    @click="openShare(link)"
                  >
                    Share
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>
      <section v-if="links.length" class="rh33-section" aria-labelledby="rh33-sources-heading">
        <div class="rh33-section-heading">
          <div>
            <h2 id="rh33-sources-heading">Which links bring more buyers?</h2>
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
              <small>{{ Number(link.views || link.unique_visitors || 0) }} visitors</small>
            </div>
          </div>
        </div>
      </section>
    </div>

    <dialog
      ref="storyDialog"
      class="rh-story-dialog"
      aria-labelledby="rh-story-heading"
      @close="closed"
      @click="backdrop"
    >
      <div class="rh-story-shell">
        <div class="rh-story-photo">
          <img :src="story[storyStep].image" :alt="story[storyStep].alt" /><span
            class="rh-story-tag"
            >Rushhour · Sharing links</span
          >
        </div>
        <div class="rh-story-content">
          <button
            class="rh-story-close"
            type="button"
            aria-label="Close walkthrough"
            @click="storyDialog.close()"
          >
            ×</button
          ><span class="rh-story-count">{{ storyStep + 1 }} of 4</span>
          <h2 id="rh-story-heading" aria-live="polite">{{ story[storyStep].title }}</h2>
          <p>{{ story[storyStep].text }}</p>
          <div class="rh-story-dots" aria-hidden="true">
            <i v-for="i in 4" :key="i" :class="{ active: i === storyStep + 1 }" />
          </div>
          <div class="rh-story-buttons">
            <button class="rh33-action tertiary" type="button" @click="storyDialog.close()">
              Skip
            </button>
            <div class="rh-story-next">
              <button
                v-if="storyStep"
                class="rh33-action secondary"
                type="button"
                @click="storyStep--"
              >
                Back</button
              ><button ref="storyNext" class="rh33-action" type="button" @click="nextStory">
                {{ storyStep === 3 ? 'Create sharing links' : 'Next' }}
              </button>
            </div>
          </div>
        </div>
      </div>
    </dialog>
    <dialog
      ref="createDialog"
      class="rh33-modal"
      aria-labelledby="rh33-create-title"
      @close="closed"
      @click="backdrop"
    >
      <div class="rh33-modal-header">
        <div>
          <h2 id="rh33-create-title">Create social links</h2>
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
        <div v-else>
          <div class="rh38-success" role="status">
            <span class="rh38-success-symbol" aria-hidden="true"
              ><svg
                width="1em"
                height="1em"
                viewBox="0 0 24 24"
                aria-hidden="true"
                focusable="false"
                style="vertical-align: middle"
              >
                <image :href="pngIconUrl('check')" width="24" height="24" /></svg
            ></span>
            <div>
              <h3>Your links are ready.</h3>
              <p>Share each link on its matching app. Your links are saved below.</p>
            </div>
          </div>
          <div class="rh33-ready-list">
            <div v-for="link in ready" :key="link.source_code" class="rh33-ready-row">
              <span
                ><WorkspacePlatformIcon :platform="platformFor(link).key" />{{ link.label }}</span
              >
              <div class="rh33-link-actions">
                <WorkspaceCopyButton
                  button-class="rh33-action secondary small"
                  compact
                  text="Copy"
                  :value="sourceUrl(link)"
                  :label="`Copy ${link.label} link`"
                  @notify="$emit('notify', $event)"
                /><button class="rh33-action tertiary small" type="button" @click="openShare(link)">
                  Share
                </button>
              </div>
            </div>
          </div>
          <div class="rh33-modal-actions">
            <WorkspaceCopyButton
              button-class="rh33-action"
              compact
              text="Copy all"
              :value="linkText(ready)"
              label="Copy all generated links"
              @notify="$emit('notify', $event)"
            /><button class="rh33-action secondary" type="button" @click="downloadLinks(ready)">
              Download links</button
            ><button class="rh33-action tertiary" type="button" @click="createDialog.close()">
              Done
            </button>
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
          <h2 id="rh33-share-title">Share this link</h2>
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
            label="Copy link"
            @notify="$emit('notify', $event)"
          />
        </div>
      </div>
    </dialog>
  </section>
</template>
