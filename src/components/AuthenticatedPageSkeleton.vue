<script setup>
import { computed } from 'vue'
import SkeletonBlock from './SkeletonBlock.vue'

const props = defineProps({ variant: { type: String, default: 'overview' }, compact: Boolean })
const form = computed(() =>
  ['message', 'entrance-form', 'access', 'bank-form', 'editor-checkout', 'editor-details'].includes(
    props.variant,
  ),
)
const detail = computed(() =>
  ['guest', 'purchase', 'guest-history', 'earnings-detail', 'order'].includes(props.variant),
)
const metrics = computed(
  () =>
    ({
      overview: 4,
      events: 3,
      attendees: 3,
      checkin: 4,
      earnings: 3,
      financial: 3,
      purchase: 3,
      order: 3,
    })[props.variant] || 0,
)
const rows = computed(() =>
  [
    'attendees',
    'checkin',
    'entrances',
    'guest-history',
    'earnings',
    'earnings-detail',
    'financial',
    'payouts',
    'tickets',
    'banks',
    'staff',
  ].includes(props.variant),
)
</script>

<template>
  <div
    class="auth-skeleton"
    :class="[`auth-skeleton--${variant}`, { 'auth-skeleton--compact': compact }]"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <span class="auth-skeleton__sr">Getting things ready…</span>
    <div class="auth-skeleton__layout" aria-hidden="true">
      <div v-if="!compact" class="auth-skeleton__heading">
        <div class="auth-skeleton__copy">
          <SkeletonBlock shape="heading" /><SkeletonBlock shape="text" />
        </div>
        <SkeletonBlock shape="button" />
      </div>

      <div
        v-if="['overview', 'events', 'event-preview'].includes(variant)"
        class="auth-skeleton__hero"
        :class="{ 'auth-skeleton__columns': variant === 'events' }"
      >
        <div class="auth-skeleton__copy">
          <SkeletonBlock shape="heading" /><SkeletonBlock shape="text" /><SkeletonBlock
            shape="short"
          /><SkeletonBlock shape="button" />
        </div>
        <SkeletonBlock shape="image" />
      </div>

      <div v-if="detail" class="auth-skeleton__panel auth-skeleton__heading">
        <div class="auth-skeleton__copy">
          <SkeletonBlock shape="label" /><SkeletonBlock shape="heading" /><SkeletonBlock
            shape="text"
          />
        </div>
        <SkeletonBlock :shape="variant === 'order' ? 'qr' : 'avatar'" />
      </div>

      <div v-if="metrics" class="auth-skeleton__metrics" :style="{ '--metric-columns': metrics }">
        <div
          v-for="metric in metrics"
          :key="metric"
          class="auth-skeleton__panel auth-skeleton__copy"
        >
          <SkeletonBlock shape="label" /><SkeletonBlock shape="value" /><SkeletonBlock
            shape="short"
          />
        </div>
      </div>

      <div
        v-if="form"
        class="auth-skeleton__columns"
        :class="{
          'auth-skeleton__columns--single': variant !== 'message' && variant !== 'entrance-form',
        }"
      >
        <div class="auth-skeleton__form">
          <SkeletonBlock shape="heading" />
          <div
            v-for="field in variant === 'message' ? 3 : 4"
            :key="field"
            class="auth-skeleton__field"
          >
            <SkeletonBlock shape="label" /><SkeletonBlock
              :shape="variant === 'message' && field === 3 ? 'textarea' : 'input'"
            /><SkeletonBlock v-if="field === 4" shape="short" />
          </div>
          <div class="auth-skeleton__actions">
            <SkeletonBlock shape="button" /><SkeletonBlock shape="button" />
          </div>
        </div>
        <div
          v-if="variant === 'message' || variant === 'entrance-form'"
          class="auth-skeleton__panel auth-skeleton__copy"
        >
          <SkeletonBlock shape="heading" /><SkeletonBlock
            :shape="variant === 'message' ? 'textarea' : 'qr'"
          /><SkeletonBlock shape="text" /><SkeletonBlock shape="short" />
        </div>
      </div>

      <div v-if="variant === 'events'" class="auth-skeleton__events">
        <div v-for="card in 3" :key="card" class="auth-skeleton__panel auth-skeleton__copy">
          <SkeletonBlock shape="image" /><SkeletonBlock shape="heading" /><SkeletonBlock
            shape="text"
          /><SkeletonBlock shape="short" /><SkeletonBlock shape="button" />
        </div>
      </div>

      <div v-if="variant === 'overview'" class="auth-skeleton__columns">
        <div class="auth-skeleton__panel auth-skeleton__copy">
          <SkeletonBlock shape="heading" /><SkeletonBlock shape="chart" /><SkeletonBlock
            shape="short"
          />
        </div>
        <div class="auth-skeleton__panel auth-skeleton__copy">
          <SkeletonBlock shape="heading" />
          <div v-for="row in 4" :key="row" class="auth-skeleton__field">
            <SkeletonBlock shape="label" /><SkeletonBlock shape="text" />
          </div>
        </div>
      </div>

      <div v-if="rows" class="auth-skeleton__panel auth-skeleton__copy">
        <SkeletonBlock shape="heading" />
        <div v-if="!compact && !detail" class="auth-skeleton__filters">
          <SkeletonBlock shape="input" /><SkeletonBlock shape="input" /><SkeletonBlock
            shape="input"
          />
        </div>
        <div v-for="row in compact ? 3 : 5" :key="row" class="auth-skeleton__row">
          <div
            v-for="cell in variant === 'banks' || variant === 'staff' ? 2 : 4"
            :key="cell"
            class="auth-skeleton__field"
          >
            <SkeletonBlock shape="label" /><SkeletonBlock v-if="cell === 1" shape="short" />
          </div>
        </div>
      </div>

      <div
        v-if="detail && variant !== 'guest-history' && variant !== 'earnings-detail'"
        class="auth-skeleton__panel auth-skeleton__copy"
      >
        <SkeletonBlock shape="heading" />
        <div v-for="fact in 4" :key="fact" class="auth-skeleton__facts">
          <SkeletonBlock shape="label" /><SkeletonBlock shape="text" />
        </div>
      </div>

      <div
        v-if="['event-preview', 'editor-tickets', 'journal'].includes(variant)"
        class="auth-skeleton__columns"
      >
        <div class="auth-skeleton__form">
          <div v-for="field in 4" :key="field" class="auth-skeleton__field">
            <SkeletonBlock shape="label" /><SkeletonBlock shape="input" />
          </div>
          <SkeletonBlock shape="button" />
        </div>
        <div class="auth-skeleton__panel auth-skeleton__copy">
          <SkeletonBlock shape="image" /><SkeletonBlock shape="heading" /><SkeletonBlock
            shape="text"
          />
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.auth-skeleton {
  --skeleton-section-gap: var(--ds-rhythm-section-gap);
  width: 100%;
  min-width: 0;
  padding-block: 4px 32px;
}
.auth-skeleton__layout {
  display: flex;
  flex-direction: column;
  gap: var(--skeleton-section-gap);
}
.auth-skeleton__heading,
.auth-skeleton__actions {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.auth-skeleton__heading > .auth-skeleton__copy {
  flex: 1;
}
.auth-skeleton__copy {
  display: flex;
  flex-direction: column;
  gap: 22px;
  min-width: 0;
}
.auth-skeleton__panel {
  border: 1px solid color-mix(in srgb, var(--color-text, #182337) 7%, transparent);
  border-radius: var(--ds-radius-card, 12px);
  padding: 24px;
  min-width: 0;
}
.auth-skeleton__hero {
  display: grid;
  grid-template-columns: 1.2fr 1fr;
  align-items: center;
  gap: 32px;
  padding: 32px;
  border-radius: 12px;
  background: color-mix(in srgb, var(--color-text, #182337) 2%, transparent);
}
.auth-skeleton__metrics {
  display: grid;
  grid-template-columns: repeat(var(--metric-columns, 3), minmax(0, 1fr));
  gap: 18px;
}
.auth-skeleton__columns {
  display: grid;
  grid-template-columns: minmax(0, 1.6fr) minmax(0, 1fr);
  gap: 32px;
  align-items: start;
}
.auth-skeleton__columns--single {
  grid-template-columns: 1fr;
}
.auth-skeleton__form {
  display: flex;
  flex-direction: column;
  gap: var(--skeleton-section-gap);
  min-width: 0;
}
.auth-skeleton__field {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-width: 0;
}
.auth-skeleton__filters {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  gap: 20px;
}
.auth-skeleton__row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  padding-block: 18px;
  border-bottom: 1px solid color-mix(in srgb, var(--color-text, #182337) 5%, transparent);
}
.auth-skeleton__events {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 24px;
}
.auth-skeleton__facts {
  display: grid;
  grid-template-columns: 1fr 2fr;
  gap: 24px;
}
.auth-skeleton--compact {
  --skeleton-section-gap: 24px;
  padding-block: 12px;
}
.auth-skeleton__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@media (max-width: 1000px) {
  .auth-skeleton__metrics {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .auth-skeleton__events {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 760px) {
  .auth-skeleton {
    --skeleton-section-gap: var(--ds-rhythm-section-gap);
  }
  .auth-skeleton--compact {
    --skeleton-section-gap: 24px;
  }
  .auth-skeleton__metrics,
  .auth-skeleton__columns,
  .auth-skeleton__hero,
  .auth-skeleton__events,
  .auth-skeleton__filters {
    grid-template-columns: 1fr;
  }
  .auth-skeleton__heading {
    align-items: stretch;
    flex-direction: column;
  }
  .auth-skeleton__row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
  .auth-skeleton__hero {
    padding: 24px;
  }
  .auth-skeleton__actions {
    flex-wrap: wrap;
    justify-content: flex-start;
  }
}
</style>
