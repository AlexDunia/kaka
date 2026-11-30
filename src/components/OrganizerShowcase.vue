<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
const activeIndex = ref(0)
const root = ref(null)
const paused = ref(false)
const visible = ref(false)
const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
let timer
let observer
const features = [
  {
    label: 'Sales',
    title: 'Watch sales come in.',
    text: 'See tickets sold, earnings, and tickets remaining.',
    stats: [
      ['Tickets sold', '612'],
      ['Revenue', '₦7.4M'],
      ['Spots left', '238'],
      ['Page views', '4,821'],
    ],
  },
  {
    label: 'Buyer sources',
    title: 'Know where buyers found you.',
    text: 'See which links bring ticket buyers.',
    rows: [
      'WhatsApp — 271 buyers — 44%',
      'Direct link — 148 buyers — 24%',
      'Instagram — 110 buyers — 18%',
    ],
  },
  {
    label: 'Discount codes',
    title: 'Offer a ticket discount.',
    text: 'Create a simple discount and see how often people use it.',
    rows: [
      'LASVIP30 — 30% off VIP tickets — 42 uses',
      'FRIENDS — ₦2,000 off any ticket — 29 uses',
      'MEDIA50 — Free ticket — 16 uses',
    ],
  },
  {
    label: 'Messages',
    title: 'Tell everyone at once.',
    text: 'Send an update to ticket holders.',
    rows: ['All attendees (612)', 'Quick update about Comedy Meets Dance', 'Send to 612 people'],
  },
  {
    label: 'At the door',
    title: 'Get people in quickly.',
    text: 'Scan a ticket or search a guest by name when they arrive.',
    stats: [
      ['Checked in', '312'],
      ['Not yet arrived', '300'],
      ['Check-in rate', '51%'],
    ],
  },
  {
    label: 'Earnings',
    title: 'See your money clearly.',
    text: 'See ticket money, fees and what is ready to withdraw.',
    rows: [
      'Available to withdraw — ₦7,415,000',
      '4 tickets sold — General, VIP — +₦50,000',
      'Platform fee — -₦500',
    ],
  },
]
const active = computed(() => features[activeIndex.value])
const stop = () => {
  if (timer) {
    clearInterval(timer)
    timer = null
  }
}
const start = () => {
  stop()
  if (!reduced && visible.value && !paused.value)
    timer = setInterval(() => (activeIndex.value = (activeIndex.value + 1) % features.length), 4800)
}
const choose = (index) => {
  activeIndex.value = index
  start()
}
const pause = () => {
  paused.value = true
  stop()
}
const resume = () => {
  paused.value = false
  start()
}
onMounted(() => {
  observer = new IntersectionObserver(
    ([entry]) => {
      visible.value = entry.intersectionRatio >= 0.3
      visible.value ? start() : stop()
    },
    { threshold: [0.3] },
  )
  observer.observe(root.value)
})
onBeforeUnmount(() => {
  stop()
  observer?.disconnect()
})
</script>
<template>
  <section ref="root" class="organizer-showcase" aria-labelledby="organizer-title">
    <div class="landing-shell">
      <header>
        <p>For organisers</p>
        <h2 id="organizer-title">Sell tickets. Welcome people.</h2>
        <span>Everything for your event, in one place.</span>
      </header>
      <div
        class="showcase-grid"
        @mouseenter="pause"
        @mouseleave="resume"
        @focusin="pause"
        @focusout="resume"
      >
        <div class="feature-list" role="tablist">
          <button
            v-for="(feature, index) in features"
            :key="feature.title"
            :class="{ active: index === activeIndex }"
            role="tab"
            :aria-selected="index === activeIndex"
            @click="choose(index)"
          >
            <b>0{{ index + 1 }}</b>
            <div>
              <small>{{ feature.label }}</small
              ><strong>{{ feature.title }}</strong
              ><span>{{ feature.text }}</span>
            </div>
            <i></i>
          </button>
        </div>
        <div class="preview">
          <Transition name="fade" mode="out-in"
            ><div :key="active.title">
              <div class="preview-head">
                <small>{{ active.label }}</small
                ><strong>Comedy Meets Dance</strong>
              </div>
              <div v-if="active.stats" class="stats">
                <div v-for="stat in active.stats" :key="stat[0]">
                  <small>{{ stat[0] }}</small
                  ><strong>{{ stat[1] }}</strong>
                </div>
              </div>
              <div class="rows">
                <p
                  v-for="row in active.rows || [
                    'Ticket sales',
                    'Gold Table · 25 sold · 5 left · 93%',
                    'VIP · 38 sold · 12 left · 76%',
                    'General Admission · 177 sold · 323 left · 35%',
                  ]"
                  :key="row"
                >
                  {{ row }}
                </p>
              </div>
            </div></Transition
          >
        </div>
      </div>
    </div>
  </section>
</template>
<style scoped>
.organizer-showcase {
  padding: clamp(96px, 10vw, 150px) 0;
  background: var(--color-surface);
  border-bottom: 1px solid var(--color-border);
  color: var(--color-text);
}
.landing-shell {
  width: var(--page-content-width);
  margin: auto;
}
header {
  max-width: 760px;
  margin-bottom: clamp(54px, 7vw, 90px);
}
header p,
.feature-list small {
  margin: 0;
  color: var(--color-accent);
  font-size: 0.73rem;
  font-weight: 800;
  letter-spacing: 0.16em;
  text-transform: uppercase;
}
header h2 {
  margin: 10px 0 0;
  font-size: clamp(2.8rem, 5.5vw, 5.4rem);
  line-height: 0.96;
  letter-spacing: -0.05em;
}
header span,
.feature-list span {
  display: block;
  color: var(--color-muted);
  line-height: 1.6;
}
.showcase-grid {
  display: grid;
  grid-template-columns: minmax(300px, 0.74fr) minmax(0, 1.26fr);
  gap: clamp(46px, 7vw, 86px);
}
.feature-list button {
  width: 100%;
  min-height: 94px;
  display: grid;
  grid-template-columns: 40px 1fr 20px;
  gap: 13px;
  padding: 17px 10px;
  border: 0;
  border-bottom: 1px solid var(--color-border);
  background: transparent;
  color: var(--color-text);
  text-align: left;
  cursor: pointer;
}
.feature-list button.active {
  border-radius: 14px;
  border-bottom-color: transparent;
  background: var(--color-tab-bg);
}
.feature-list b {
  color: var(--color-muted);
  font-size: 0.72rem;
}
.feature-list strong {
  display: block;
  margin: 4px 0;
  font-size: 1rem;
}
.feature-list span {
  font-size: 0.77rem;
}
.feature-list i {
  align-self: center;
  color: var(--color-accent);
  font-style: normal;
  opacity: 0;
}
.feature-list .active i {
  opacity: 1;
}
.preview {
  min-height: 600px;
  padding: 24px;
  border: 1px solid var(--color-border);
  border-radius: 22px;
  background: var(--color-bg);
}
.preview-head {
  display: grid;
  gap: 5px;
  padding-bottom: 17px;
  border-bottom: 1px solid var(--color-border);
}
.preview-head small,
.stats small {
  color: var(--color-muted);
  font-size: 0.68rem;
}
.preview-head strong {
  font-size: 0.95rem;
}
.stats {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  padding: 18px 0;
}
.stats div {
  padding: 14px;
  border-radius: 14px;
  background: var(--color-tab-bg);
}
.stats strong {
  display: block;
  margin-top: 8px;
  font-size: 1.4rem;
}
.rows {
  overflow: hidden;
  margin-top: 12px;
  border: 1px solid var(--color-border);
  border-radius: 15px;
}
.rows p {
  margin: 0;
  padding: 14px;
  border-bottom: 1px solid var(--color-border);
  font-size: 0.75rem;
}
.rows p:last-child {
  border: 0;
}
.fade-enter-active,
.fade-leave-active {
  transition:
    opacity 0.2s ease,
    transform 0.2s ease;
}
.fade-enter-from,
.fade-leave-to {
  opacity: 0;
  transform: translateY(7px);
}
@media (max-width: 700px) {
  .landing-shell {
    width: var(--page-content-width);
  }
  .showcase-grid {
    grid-template-columns: 1fr;
  }
  .feature-list {
    display: flex;
    overflow-x: auto;
    gap: 8px;
    padding-bottom: 8px;
  }
  .feature-list button {
    min-width: 210px;
    border: 1px solid var(--color-border);
    border-radius: 12px;
  }
  .feature-list span {
    display: none;
  }
  .preview {
    min-height: 0;
  }
  .stats {
    grid-template-columns: repeat(2, 1fr);
  }
}
@media (prefers-reduced-motion: reduce) {
  .fade-enter-active,
  .fade-leave-active {
    transition: none;
  }
}
</style>
