<script setup>
import { nextTick, ref } from 'vue'
defineProps({ selected: String })
const emit = defineEmits(['navigate'])
const buttons = ref([])
const tabs = ['promotion', 'discounts']
function select(tab) {
  emit('navigate', { view: 'share', ...(tab === 'discounts' ? { tab } : {}) })
}
async function keys(event, index) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index
  select(tabs[next])
  await nextTick()
  buttons.value[next]?.focus()
}
</script>
<template>
  <div class="rh-tabbar rh-promo-tabs" role="tablist" aria-label="Promote sections">
    <button
      v-for="(tab, index) in tabs"
      :key="tab"
      :ref="
        (el) => {
          buttons[index] = el
        }
      "
      :id="`rh-promo-tab-${tab}`"
      class="rh-tab"
      role="tab"
      type="button"
      :aria-selected="selected === tab"
      :tabindex="selected === tab ? 0 : -1"
      @click="select(tab)"
      @keydown="keys($event, index)"
    >
      {{ tab === 'promotion' ? 'Promotion' : 'Discounts' }}
    </button>
  </div>
</template>

<style scoped>
#app .event-workspace .rh-tabbar.rh-promo-tabs {
  gap: var(--rh-auth-tab-gap);
  margin: 0 0 var(--rh-auth-section-gap) !important;
  border-bottom: 0;
}

#app .event-workspace .rh-promo-tabs .rh-tab {
  flex: none;
  min-height: 44px;
  padding: 12px 0;
  border-bottom: 1px solid transparent;
  font-size: 14px;
  font-weight: var(--ds-weight-medium);
}

#app .event-workspace .rh-promo-tabs .rh-tab[aria-selected='true'] {
  color: var(--rh-color-brand-accent);
  border-bottom-color: currentColor;
  font-weight: var(--ds-weight-semibold);
}

@media (max-width: 760px) {
  #app .event-workspace .rh-tabbar.rh-promo-tabs {
    gap: var(--rh-auth-tab-gap);
    margin-bottom: var(--rh-auth-section-gap) !important;
  }
}
</style>
