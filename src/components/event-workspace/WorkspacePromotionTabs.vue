<script setup>
import { nextTick, ref } from 'vue'
import { pngIconUrl } from '@/constants/pngIcons'
const props = defineProps({ selected: String })
const emit = defineEmits(['navigate'])
const buttons = ref([])
const tabs = ['promotion', 'discounts']
function select(tab, button) {
  if (tab === props.selected) {
    button
      ?.querySelector('.rh-promotion-tab-motion')
      ?.getAnimations()
      .forEach((animation) => {
        animation.currentTime = 0
      })
    return
  }
  emit('navigate', { view: 'share', ...(tab === 'discounts' ? { tab } : {}) })
}
async function keys(event, index) {
  if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) return
  event.preventDefault()
  event.stopPropagation()
  const next = event.key === 'Home' ? 0 : event.key === 'End' ? 1 : 1 - index
  select(tabs[next], buttons.value[next])
  await nextTick()
  buttons.value[next]?.focus()
}
</script>
<template>
  <header class="rh-promotion-header">
    <div class="rh-tabbar rh-promo-tabs rh-hero-tabs" role="tablist" aria-label="Promote sections">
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
        @click="select(tab, $event.currentTarget)"
        @keydown="keys($event, index)"
      >
        <span class="rh-promotion-tab-motion" aria-hidden="true">
          <img
            class="rh-promotion-tab-emoji"
            :src="pngIconUrl(tab === 'promotion' ? 'megaphone' : 'discount')"
            alt=""
          />
        </span>
        {{ tab === 'promotion' ? 'Promotions' : 'Discounts' }}
      </button>
    </div>
  </header>
</template>
