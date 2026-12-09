<script setup>
import { useRoute } from 'vue-router'
import { computed } from 'vue'
import { earningsFilters } from './earningsModel'
import WorkspaceFinancialRecords from './WorkspaceFinancialRecords.vue'
const props = defineProps({ model: Object, money: Function, overview: Object, tab: String })
const emit = defineEmits(['navigate', 'refresh'])
const route = useRoute()
const filters = computed(() => ({
  ...earningsFilters(route.query, props.overview),
  ...(!route.query.code && props.tab === 'discounts' ? { source: 'discount' } : {}),
  ...(!route.query.source && props.tab === 'social' ? { source: 'social' } : {}),
}))
const href = `${route.path}?view=payout`
const go = () => emit('navigate', { view: 'payout' })
</script>
<template>
  <section class="rhe-card">
    <a class="rh-v26-back" :href="href" @click.prevent="go">Back to earnings</a>
    <WorkspaceFinancialRecords
      :event-id="overview.event?.id"
      :filters="filters"
      @changed="emit('refresh')"
    />
  </section>
</template>
