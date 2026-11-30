<script setup>
import { useRoute } from 'vue-router'
import WorkspaceFinancialRecords from './WorkspaceFinancialRecords.vue'
defineProps({ model: Object, money: Function, overview: Object, tab: String })
const emit = defineEmits(['navigate', 'refresh'])
const route = useRoute()
const href = `${route.path}?view=payout`
const go = () => emit('navigate', { view: 'payout' })
</script>
<template>
  <section class="rhe-card">
    <a class="rh-v26-back" :href="href" @click.prevent="go">Back to earnings</a>
    <WorkspaceFinancialRecords :event-id="overview.event?.id" @changed="emit('refresh')" />
  </section>
</template>
