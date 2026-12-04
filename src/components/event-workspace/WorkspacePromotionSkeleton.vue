<script setup>
defineProps({ variant: { type: String, default: 'discounts' }, bodyOnly: Boolean })
</script>

<template>
  <div
    class="promo-skeleton"
    :class="`promo-skeleton--${variant}`"
    role="status"
    aria-live="polite"
    aria-busy="true"
  >
    <span class="promo-skeleton__sr">Getting things ready…</span>
    <div aria-hidden="true" class="promo-skeleton__layout">
      <template v-if="variant === 'links'">
        <div v-for="row in 3" :key="row" class="promo-skeleton__field">
          <span class="promo-skeleton__shape promo-skeleton__label" />
          <span class="promo-skeleton__shape promo-skeleton__input" />
        </div>
      </template>
      <template v-else-if="variant === 'discount-form'">
        <div v-for="(section, index) in [4, 2, 2]" :key="index" class="promo-skeleton__section">
          <div v-for="field in section" :key="field" class="promo-skeleton__field">
            <span class="promo-skeleton__shape promo-skeleton__label" />
            <span class="promo-skeleton__shape promo-skeleton__input" />
            <span v-if="field === section" class="promo-skeleton__shape promo-skeleton__helper" />
          </div>
        </div>
        <span class="promo-skeleton__shape promo-skeleton__button" />
      </template>
      <template v-else>
        <div v-if="!bodyOnly" class="promo-skeleton__intro">
          <div class="promo-skeleton__copy">
            <span class="promo-skeleton__shape promo-skeleton__heading" />
            <span class="promo-skeleton__shape promo-skeleton__paragraph" />
          </div>
          <span class="promo-skeleton__shape promo-skeleton__button" />
        </div>
        <div class="promo-skeleton__metrics">
          <div v-for="card in 3" :key="card" class="promo-skeleton__card">
            <span class="promo-skeleton__shape promo-skeleton__label" />
            <span class="promo-skeleton__shape promo-skeleton__value" />
            <span class="promo-skeleton__shape promo-skeleton__helper" />
          </div>
        </div>
        <div class="promo-skeleton__panel">
          <div class="promo-skeleton__intro">
            <div class="promo-skeleton__copy">
              <span class="promo-skeleton__shape promo-skeleton__heading" />
              <span class="promo-skeleton__shape promo-skeleton__paragraph" />
            </div>
            <span class="promo-skeleton__shape promo-skeleton__button" />
          </div>
          <div v-if="variant !== 'discount-detail'" class="promo-skeleton__filters">
            <span class="promo-skeleton__shape promo-skeleton__input" />
            <span class="promo-skeleton__shape promo-skeleton__button" />
          </div>
          <div v-for="row in 3" :key="row" class="promo-skeleton__row">
            <span
              v-for="cell in 4"
              :key="cell"
              class="promo-skeleton__shape promo-skeleton__label"
            />
          </div>
        </div>
      </template>
    </div>
  </div>
</template>

<style scoped>
.promo-skeleton {
  --skeleton-gap: var(--ds-rhythm-section-gap);
  width: 100%;
  padding-block: 0 var(--skeleton-gap);
}
.promo-skeleton--links {
  --skeleton-gap: 24px;
  padding-block: 16px 0;
}
.promo-skeleton__layout,
.promo-skeleton__section {
  display: flex;
  flex-direction: column;
  gap: var(--skeleton-gap);
}
.promo-skeleton--discount-form {
  padding-top: var(--skeleton-gap);
}
.promo-skeleton__intro,
.promo-skeleton__filters {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 24px;
}
.promo-skeleton__copy {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 20px;
}
.promo-skeleton__shape {
  display: block;
  position: relative;
  overflow: hidden;
  border-radius: 6px;
  background: color-mix(in srgb, var(--ds-text-primary, #182337) 6%, transparent);
}
.promo-skeleton__shape::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(100deg, transparent 15%, rgb(255 255 255 / 65%) 50%, transparent 85%);
  transform: translateX(-100%);
  animation: promo-skeleton-shimmer 1.6s ease-in-out infinite;
}
.promo-skeleton__heading {
  width: min(330px, 85%);
  height: 24px;
}
.promo-skeleton__paragraph {
  width: min(420px, 90%);
  height: 14px;
}
.promo-skeleton__button {
  width: 180px;
  height: 44px;
  flex-shrink: 0;
}
.promo-skeleton__metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 18px;
}
.promo-skeleton__card,
.promo-skeleton__panel {
  padding: 24px;
  border: 1px solid color-mix(in srgb, var(--ds-text-primary, #182337) 7%, transparent);
  border-radius: 12px;
}
.promo-skeleton__card {
  display: flex;
  flex-direction: column;
  gap: 24px;
}
.promo-skeleton__label {
  width: min(170px, 70%);
  height: 14px;
}
.promo-skeleton__value {
  width: 32px;
  height: 24px;
}
.promo-skeleton__helper {
  width: min(230px, 80%);
  height: 12px;
}
.promo-skeleton__panel {
  display: flex;
  flex-direction: column;
  gap: 36px;
}
.promo-skeleton__input {
  width: 100%;
  height: 50px;
}
.promo-skeleton__filters .promo-skeleton__input {
  max-width: 340px;
}
.promo-skeleton__row {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 20px;
  padding-block: 18px;
}
.promo-skeleton__field {
  display: flex;
  flex-direction: column;
  gap: 12px;
}
.promo-skeleton__sr {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip-path: inset(50%);
  white-space: nowrap;
}
@keyframes promo-skeleton-shimmer {
  to {
    transform: translateX(100%);
  }
}
@media (max-width: 760px) {
  .promo-skeleton {
    --skeleton-gap: var(--ds-rhythm-section-gap);
  }
  .promo-skeleton__metrics {
    grid-template-columns: 1fr;
    gap: 24px;
  }
  .promo-skeleton__intro,
  .promo-skeleton__filters {
    align-items: stretch;
    flex-direction: column;
  }
  .promo-skeleton__button {
    width: 100%;
  }
  .promo-skeleton__row {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 24px;
  }
}
@media (prefers-reduced-motion: reduce) {
  .promo-skeleton__shape::after {
    animation: none;
    display: none;
  }
}
</style>
