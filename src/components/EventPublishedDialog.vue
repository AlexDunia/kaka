<script setup>
import { onMounted, ref, watch } from 'vue'
import { pngIconUrl } from '@/constants/pngIcons'

const props = defineProps({ title: String, image: String, url: String })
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
    await navigator.clipboard.writeText(props.url)
    copyFeedback.value = 'Event link copied. Ready to share.'
  } catch {
    copyFeedback.value = 'We could not copy the link. Select and copy it below.'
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
    aria-labelledby="event-published-title"
    aria-describedby="event-published-description"
    @close="emit('close')"
  >
    <button
      autofocus
      type="button"
      class="publish-dismiss"
      aria-label="Close and go to dashboard"
      @click="dialog.close()"
    >
      <img :src="pngIconUrl('close')" alt="" />
    </button>
    <div class="publish-art">
      <figure :class="{ 'is-ready': !imageLoading }" :aria-busy="imageLoading">
        <div class="publish-cover-frame">
          <div v-if="imageLoading" class="publish-cover-skeleton" aria-hidden="true"></div>
          <img
            v-if="image && !imageFailed"
            ref="cover"
            class="publish-cover"
            :class="{ 'is-loaded': !imageLoading }"
            :src="image"
            :alt="title"
            @load="finishImage"
            @error="finishImage"
          />
          <p v-if="imageFailed || !image" class="publish-cover-fallback">
            Your event is ready to share.
          </p>
        </div>
        <figcaption>{{ title }}</figcaption>
      </figure>
    </div>
    <div class="publish-content">
      <img
        class="publish-celebration"
        :class="{ 'is-ready': !imageLoading }"
        :src="pngIconUrl('sparkles')"
        alt=""
      />
      <h1 id="event-published-title">Your event <em>is live.</em></h1>
      <p id="event-published-description">
        Your event deserves to be seen.<br />Share a social link and see where ticket sales come
        from.
      </p>
      <div class="publish-actions">
        <button type="button" class="publish-primary" @click="emit('promote')">
          Create social links
        </button>
        <button type="button" @click="emit('view')">View event</button>
      </div>
      <p v-if="copyFeedback" role="status">{{ copyFeedback }}</p>
      <div class="publish-link">
        <a :href="url">{{ url }}</a
        ><button type="button" @click="copyLink">Copy link</button>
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
  border: 1px solid var(--ce-p4);
  border-radius: var(--ds-radius-overlay);
  background: var(--ce-paper);
  color: var(--ce-ink);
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
  border: 1px solid var(--ce-p4);
  border-radius: var(--ds-radius-control);
  background: var(--ce-paper);
  color: var(--ce-ink);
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
  background: var(--ce-p3);
}
.event-published button:active {
  transform: translateY(0);
}
.event-published button:focus-visible,
.publish-link a:focus-visible {
  outline: 3px solid var(--ce-acc);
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
  background: radial-gradient(ellipse at bottom, var(--ce-acc-soft), var(--ce-p3) 80%);
}
.publish-art figure {
  margin: 0;
  overflow: hidden;
  border-radius: var(--ds-radius-card);
  background: var(--ce-paper);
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
  color: var(--ce-acc);
}
p {
  margin: 0;
  color: var(--ce-ink3);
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
  background: var(--ce-acc);
  border-color: var(--ce-acc);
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
  border: 1px solid var(--ce-p4);
  border-radius: var(--ds-radius-control);
  background: var(--ce-p3);
}
.publish-link a {
  flex: 1;
  min-width: 0;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  color: var(--ce-ink3);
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
  background: var(--ce-p3);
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
  background: var(--ce-p3);
}
.publish-cover-skeleton::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    90deg,
    transparent,
    color-mix(in srgb, var(--ce-ink) 6%, transparent),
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
}
@media (prefers-reduced-motion: reduce) {
  .publish-art figure.is-ready,
  .publish-celebration.is-ready,
  .publish-cover-skeleton::after {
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
