<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { pngIconUrl } from '@/constants/pngIcons'

const props = defineProps({
  title: String,
  image: String,
  url: String,
  variant: { type: String, default: 'event' },
  copyValue: String,
  description: String,
})
const discount = computed(() => props.variant === 'discount')
const socialLinks = computed(() => props.variant === 'social-links')
const emit = defineEmits(['close', 'promote', 'view'])
const dialog = ref(null)
const copyFeedback = ref('')
const cover = ref(null)
const imageLoading = ref(Boolean(props.image))
const imageFailed = ref(false)
watch(
  () => props.image,
  (image) => {
    imageLoading.value = Boolean(image)
    imageFailed.value = false
  },
)
function finishImage(event) {
  imageFailed.value = event.type === 'error'
  imageLoading.value = false
}
async function copyLink() {
  try {
    await navigator.clipboard.writeText(props.copyValue || props.url)
    copyFeedback.value = socialLinks.value
      ? 'Your sharing links are copied. Ready to share.'
      : 'Event link copied. Ready to share.'
  } catch {
    copyFeedback.value = socialLinks.value
      ? 'We could not copy your links. Use the copy buttons on your sharing links below.'
      : 'We could not copy the link. Select and copy it below.'
  }
}
onMounted(() => {
  dialog.value.showModal()
  if (cover.value?.complete) {
    imageFailed.value = cover.value.naturalWidth === 0
    imageLoading.value = false
  }
})
</script>

<template>
  <dialog
    ref="dialog"
    class="event-published"
    :class="{ 'sharing-confirmation': socialLinks, 'discount-confirmation': discount }"
    aria-labelledby="event-published-title"
    aria-describedby="event-published-description"
    @close="emit('close')"
  >
    <button
      autofocus
      type="button"
      class="publish-dismiss"
      :aria-label="
        discount
          ? 'Close discount code confirmation'
          : socialLinks
            ? 'Close sharing links confirmation'
            : 'Close and go to dashboard'
      "
      @click="dialog.close()"
    >
      <svg
        width="16"
        height="16"
        viewBox="0 0 24 24"
        fill="none"
        stroke="currentColor"
        stroke-width="1.8"
        stroke-linecap="round"
        aria-hidden="true"
      >
        <path d="m6 6 12 12M18 6 6 18" />
      </svg>
    </button>
    <div v-if="!socialLinks" class="publish-art">
      <figure :class="{ 'is-ready': !imageLoading }" :aria-busy="imageLoading">
        <div class="publish-cover-frame">
          <div v-if="imageLoading" class="publish-cover-skeleton" aria-hidden="true"></div>
          <img
            v-if="image && !imageFailed"
            ref="cover"
            class="publish-cover"
            :class="{ 'is-loaded': !imageLoading }"
            :src="image"
            :alt="discount ? '' : title"
            @load="finishImage"
            @error="finishImage"
          />
          <p v-if="imageFailed || !image" class="publish-cover-fallback">
            {{ discount ? 'Your discount code is ready.' : 'Your event is ready to share.' }}
          </p>
        </div>
        <figcaption v-if="!discount">{{ title }}</figcaption>
      </figure>
    </div>
    <div class="publish-content">
      <span v-if="discount" class="discount-congratulations" role="img" aria-label="Congratulations"
        >🎉</span
      >
      <img
        v-else
        class="publish-celebration"
        :class="{ 'is-ready': socialLinks || !imageLoading }"
        :src="pngIconUrl(socialLinks ? 'link' : 'sparkles')"
        alt=""
      />
      <h1 id="event-published-title">
        <template v-if="discount">Your discount code is ready</template>
        <template v-else-if="socialLinks">Your sharing links are ready</template>
        <template v-else>Your event <em>is live.</em></template>
      </h1>
      <p id="event-published-description">
        <template v-if="discount"
          ><slot name="description">{{ description }}</slot></template
        >
        <template v-else-if="socialLinks">
          Share your event on the apps you chose. Your links are saved here whenever you need them.
        </template>
        <template v-else>
          Your event deserves to be seen.<br />Share a social link and see where ticket sales come
          from.
        </template>
      </p>
      <div class="publish-actions">
        <button v-if="discount" type="button" @click="copyLink">Copy link</button>
        <button type="button" class="publish-primary" @click="emit('promote')">
          {{ discount ? 'Done' : socialLinks ? 'View sharing links' : 'Create social links' }}
        </button>
        <button v-if="!discount" type="button" @click="emit('view')">
          {{ socialLinks ? 'Download links' : 'View event' }}
        </button>
      </div>
      <p v-if="copyFeedback" role="status">{{ copyFeedback }}</p>
      <div v-if="discount && copyFeedback" class="publish-link">
        <a :href="url">{{ url }}</a>
      </div>
      <div v-if="!discount" class="publish-link">
        <a v-if="!socialLinks" :href="url">{{ url }}</a>
        <button type="button" @click="copyLink">
          {{ socialLinks ? 'Copy all links' : 'Copy link' }}
        </button>
      </div>
    </div>
  </dialog>
</template>

<style scoped>
.event-published {
  position: fixed;
  inset: 0;
  box-sizing: border-box;
  width: min(580px, calc(100% - 32px));
  max-height: calc(100dvh - 32px);
  margin: auto;
  padding: 0;
  overflow: auto;
  border: 1px solid var(--ce-p4, var(--ds-color-border));
  border-radius: var(--ds-radius-overlay);
  background: var(--ce-paper, var(--ds-color-surface));
  color: var(--ce-ink, var(--ds-color-text));
  box-shadow: var(--ds-shadow-card);
  text-align: center;
  font-family: var(--ds-font-body);
}
.event-published::backdrop {
  background: #12101b88;
  backdrop-filter: blur(7px);
}
.event-published button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  min-height: 44px;
  padding: 11px 16px;
  border: 1px solid var(--ce-p4, var(--ds-color-border));
  border-radius: var(--ds-radius-control);
  background: var(--ce-paper, var(--ds-color-surface));
  color: var(--ce-ink, var(--ds-color-text));
  font: inherit;
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    transform 0.18s ease,
    box-shadow 0.18s ease,
    background 0.18s ease;
}
.event-published button:hover {
  transform: translateY(-2px);
  box-shadow: var(--ds-shadow-card);
  background: var(--ce-p3, var(--ds-color-surface-subtle));
}
.event-published button:active {
  transform: translateY(0);
}
.event-published button:focus-visible,
.publish-link a:focus-visible {
  outline: 3px solid var(--ce-acc, var(--ds-color-brand));
  outline-offset: 3px;
}
.event-published button img {
  width: 22px;
  height: 22px;
  object-fit: contain;
  transition: transform 0.18s ease;
}
.event-published button:hover img {
  transform: rotate(-9deg) scale(1.1);
}
.event-published .publish-dismiss {
  position: absolute;
  top: 12px;
  right: 12px;
  z-index: 1;
  width: 44px;
  padding: 10px;
  border-radius: var(--ds-radius-pill);
}
.publish-art {
  padding: 40px 56px 26px;
  background: radial-gradient(
    ellipse at bottom,
    var(--ce-acc-soft, var(--ds-color-selection-soft)),
    var(--ce-p3, var(--ds-color-surface-subtle)) 80%
  );
}
.publish-art figure {
  margin: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-card);
  background: var(--ce-paper, var(--ds-color-surface));
  box-shadow: var(--ds-shadow-card);
}
.publish-cover {
  display: block;
  width: 100%;
  aspect-ratio: 16/9;
  object-fit: cover;
}
figcaption {
  padding: 14px 18px;
  font-family: var(--ds-font-heading);
  font-size: 19px;
  font-weight: 600;
  text-align: left;
  overflow-wrap: anywhere;
}
.publish-content {
  padding: 20px 28px 28px;
}
.publish-celebration {
  width: 48px;
  height: 48px;
  object-fit: contain;
}
h1 {
  margin: 8px 0 12px;
  font-family: var(--ds-font-heading);
  font-size: clamp(26px, 5vw, 36px);
  line-height: 1.15;
  font-weight: 600;
}
h1 em {
  color: var(--ce-acc, var(--ds-color-brand));
}
p {
  margin: 0;
  color: var(--ce-ink3, var(--ds-color-text-secondary));
  font-size: 14px;
  line-height: 1.7;
}
.publish-actions {
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 10px;
  margin: 22px 0 18px;
}
.event-published .publish-primary {
  background: var(--ce-acc, var(--ds-color-brand));
  border-color: var(--ce-acc, var(--ds-color-brand));
  color: var(--ds-color-on-brand);
}
.event-published .publish-primary:hover {
  background: var(--ds-color-brand-hover);
}
.publish-link {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 5px 5px 5px 12px;
  border: 1px solid var(--ce-p4, var(--ds-color-border));
  border-radius: var(--ds-radius-control);
  background: var(--ce-p3, var(--ds-color-surface-subtle));
}
.publish-link a,
.publish-link-summary {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ce-ink3, var(--ds-color-text-secondary));
  font-size: 12px;
  text-align: left;
}
.publish-link:focus-within a,
.publish-link:hover a {
  white-space: normal;
  overflow-wrap: anywhere;
}
.publish-link button {
  flex-shrink: 0;
  font-size: 12px;
  padding: 8px;
}
.publish-cover-frame {
  position: relative;
  aspect-ratio: 16/9;
  background: var(--ce-p3, var(--ds-color-surface-subtle));
  overflow: hidden;
}
.publish-cover {
  opacity: 0;
  transition: opacity var(--ds-motion-reveal) ease;
}
.publish-cover.is-loaded {
  opacity: 1;
}
.publish-cover-skeleton {
  position: absolute;
  inset: 0;
  overflow: hidden;
  background: var(--ce-p3, var(--ds-color-surface-subtle));
}
.publish-cover-skeleton::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--ce-ink, var(--ds-color-text)) 6%, transparent),
    transparent
  );
  animation: publish-shimmer var(--ds-motion-page-skeleton) ease-in-out infinite;
  transform: translateX(-100%);
}
.publish-cover-fallback {
  position: absolute;
  inset: 0;
  display: grid;
  place-items: center;
  padding: 16px;
}
.publish-art figure.is-ready {
  transform-origin: 50% 80%;
  animation: publish-cover-celebrate calc(var(--ds-motion-success) * 2.5)
    var(--ds-motion-popup-enter) ease-out both;
}
.publish-celebration.is-ready {
  animation: publish-sparkle-celebrate calc(var(--ds-motion-success) * 2.5)
    var(--ds-motion-popup-enter) ease-out both;
}
@keyframes publish-cover-celebrate {
  0% {
    transform: translateY(18px) rotate(-3deg) scale(0.95);
  }
  32% {
    transform: translateY(-14px) rotate(2deg) scale(1.025);
  }
  55% {
    transform: translateY(6px) rotate(-1deg) scale(0.995);
  }
  74% {
    transform: translateY(-4px) rotate(0.5deg) scale(1.005);
  }
  88% {
    transform: translateY(1px) rotate(-0.2deg);
  }
  100% {
    transform: none;
  }
}
@keyframes publish-sparkle-celebrate {
  0% {
    transform: scale(0.7) rotate(-18deg);
  }
  32% {
    transform: translateY(-9px) scale(1.18) rotate(14deg);
  }
  55% {
    transform: translateY(3px) scale(0.96) rotate(-8deg);
  }
  74% {
    transform: translateY(-3px) scale(1.06) rotate(4deg);
  }
  100% {
    transform: none;
  }
}
@keyframes publish-shimmer {
  to {
    transform: translateX(100%);
  }
}
.event-published.sharing-confirmation {
  width: min(520px, calc(100% - 32px));
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
  border-color: var(--ds-color-border);
}
.sharing-confirmation .publish-content {
  padding: var(--ds-rhythm-card-padding);
}
.sharing-confirmation .publish-celebration {
  display: block;
  width: 56px;
  height: 56px;
  margin: var(--ds-space-8) auto var(--ds-space-24);
}
.sharing-confirmation .publish-celebration.is-ready {
  animation: sharing-link-float 3s ease-in-out var(--ds-motion-popup-enter) 3;
}
.sharing-confirmation h1 {
  margin: 0 0 var(--ds-space-16);
  font: var(--ds-weight-semibold) var(--ds-size-h1) / 1.3 var(--ds-font-heading);
  letter-spacing: -0.025em;
  color: var(--ds-color-text);
}
.sharing-confirmation p {
  font: var(--ds-weight-regular) var(--ds-size-body) / 1.6 var(--ds-font-body);
  color: var(--ds-color-text-secondary);
}
.sharing-confirmation .publish-actions {
  gap: var(--ds-space-12);
  margin: var(--ds-space-32) 0 var(--ds-space-16);
}
.sharing-confirmation button {
  font-family: var(--ds-font-body);
  font-size: var(--ds-size-body);
  font-weight: var(--ds-weight-semibold);
  letter-spacing: normal;
  text-transform: none;
  white-space: normal;
  border-color: var(--ds-color-border);
  background: var(--ds-color-surface);
  color: var(--ds-color-text);
}
.sharing-confirmation button:hover {
  transform: none;
  background: var(--ds-color-surface-subtle);
}
.sharing-confirmation .publish-primary {
  color: var(--ds-color-on-brand);
  background: var(--ds-color-brand);
  border-color: var(--ds-color-brand);
}
.sharing-confirmation .publish-primary:hover {
  background: var(--ds-color-brand-hover);
}
.sharing-confirmation .publish-dismiss {
  top: var(--ds-space-16);
  right: var(--ds-space-16);
  width: 32px;
  min-height: 32px;
  padding: var(--ds-space-8);
  border: 0;
  background: var(--ds-color-surface-subtle);
}
.sharing-confirmation .publish-dismiss img {
  width: 16px;
  height: 16px;
}
.sharing-confirmation .publish-link {
  justify-content: center;
  padding: 0;
  border: 0;
  background: transparent;
}
.sharing-confirmation .publish-link button {
  background: transparent;
  border-color: transparent;
  color: var(--ds-color-text-secondary);
}
@keyframes sharing-link-float {
  0%,
  100% {
    transform: translateY(0) rotate(0);
  }
  50% {
    transform: translateY(-4px) rotate(-4deg);
  }
}
@media (max-width: 480px) {
  .publish-art {
    padding: 50px 32px 24px;
  }
  .publish-content {
    padding: 18px 18px 24px;
  }
  .publish-actions {
    flex-direction: column;
  }
  .publish-link button img {
    display: none;
  }
  .sharing-confirmation .publish-content {
    padding: var(--ds-space-40) var(--ds-rhythm-card-padding-mobile)
      var(--ds-rhythm-card-padding-mobile);
  }
}
/* The discount confirmation keeps the shared dialog motion, without the cover bounce. */
.event-published.discount-confirmation {
  width: min(660px, calc(100% - 32px));
  --ds-motion-popup-offset: 6px;
  --ds-motion-popup-scale: 0.99;
  --ds-motion-popup-ease-enter: cubic-bezier(0.2, 0, 0, 1);
}
.discount-confirmation .publish-art {
  padding: 20px 52px;
}
.discount-confirmation .publish-art figure {
  width: min(100%, 248px);
  margin: 0 auto;
  box-shadow: none;
}
.discount-confirmation .publish-art figure.is-ready,
.discount-confirmation .publish-celebration.is-ready {
  animation: none;
}
.discount-confirmation .publish-content {
  padding: 16px 32px 24px;
}
.discount-confirmation .publish-celebration {
  width: 24px;
  height: 24px;
}
.discount-congratulations {
  display: inline-block;
  font-size: 28px;
  line-height: 1.3;
}
.discount-confirmation h1 {
  font-size: var(--ds-size-h1);
  line-height: 1.3;
}
.discount-confirmation .publish-actions {
  margin-bottom: 0;
}
.discount-confirmation .publish-dismiss {
  width: 32px;
  min-height: 32px;
  padding: 8px;
  top: 10px;
  right: 10px;
}
.discount-confirmation button:hover {
  transform: none;
  box-shadow: none;
}
@media (max-width: 600px) {
  .discount-confirmation .publish-art {
    padding: 16px 44px;
  }
  .discount-confirmation .publish-art figure {
    width: min(100%, 220px);
  }
  .discount-confirmation .publish-content {
    padding: 16px 20px 24px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .publish-art figure.is-ready,
  .publish-celebration.is-ready,
  .publish-cover-skeleton::after {
    animation: none;
  }
  .sharing-confirmation .publish-celebration.is-ready {
    animation: none;
  }
  .event-published button,
  .event-published button img,
  .publish-cover {
    transition: none;
  }
  .event-published button:hover,
  .event-published button:hover img {
    transform: none;
  }
}
</style>

<style scoped>
.publish-dismiss svg {
  color: var(--ds-color-brand);
}
</style>
