<script setup>
import AuthenticatedPageSkeleton from '@/components/AuthenticatedPageSkeleton.vue'
import { usePageLoading } from '@/composables/usePageLoading'

import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import WorkspaceDoorCheckin from '@/components/event-workspace/WorkspaceDoorCheckin.vue'
import WorkspaceAttendees from '@/components/event-workspace/WorkspaceAttendees.vue'
import { bookingHeader } from '@/components/event-workspace/bookingNavigation'
import { getAdmissionContext, operationsError } from '@/services/eventOperationsService'
const route = useRoute(),
  router = useRouter(),
  context = ref(null),
  error = ref(''),
  message = ref(''),
  loading = ref(true)
let version = 0
const overview = computed(() => ({
  event: { ...context.value?.event, timezone: context.value?.event.event_timezone },
}))
const page = computed(() =>
  context.value?.role !== 'door' && ['attendees', 'purchase'].includes(route.query.view)
    ? route.query.view
    : 'checkin',
)
const pageSkeleton = usePageLoading({
  pending: loading,
  key: () =>
    [
      route.params.eventId,
      page.value,
      route.query.entrance,
      route.query.history,
      route.query.doorGuest,
      route.query.order,
    ].join(':'),
})
const bookingNavigation = computed(() =>
  bookingHeader(page.value, route.query, overview.value.event.ticket_mode === 'free'),
)
async function load() {
  const request = ++version
  context.value = null
  loading.value = true
  error.value = ''
  try {
    const result = await getAdmissionContext(route.params.eventId)
    if (request === version) context.value = result
  } catch (err) {
    if (request === version) error.value = operationsError(err)
  } finally {
    if (request === version) loading.value = false
  }
}
function navigate(query) {
  const next = typeof query === 'string' ? { view: query } : query
  void router.push({ query: next })
}
watch(() => route.params.eventId, load, { immediate: true })
onBeforeUnmount(() => {
  version++
})
</script>
<template>
  <div class="event-workspace">
    <main
      class="main-inner content"
      :aria-busy="pageSkeleton"
      :data-page-loading="pageSkeleton || undefined"
    >
      <header class="rh-page-heading">
        <button
          v-if="bookingNavigation"
          type="button"
          class="small-circle"
          :aria-label="bookingNavigation.backLabel"
          @click="navigate(bookingNavigation.destination)"
        >
          <svg
            class="workspace-back-arrow"
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="1.75"
            stroke-linecap="round"
            stroke-linejoin="round"
            aria-hidden="true"
          >
            <path d="m14 6-6 6 6 6M8 12h12" />
          </svg>
        </button>
        <div>
          <span class="rh-eyebrow">Event day</span>
          <h1>{{ bookingNavigation?.title || context?.event.title || 'Door check-in' }}</h1>
        </div>
        <nav class="rh-form-actions" aria-label="Event operations">
          <button class="rh-button rh-button-outline" @click="navigate({ view: 'checkin' })">
            Door check-in</button
          ><button
            v-if="context && context.role !== 'door'"
            class="rh-button rh-button-outline"
            @click="navigate({ view: 'attendees' })"
          >
            Attendees
          </button>
        </nav>
      </header>
      <AuthenticatedPageSkeleton
        v-if="pageSkeleton"
        :variant="page === 'attendees' ? 'attendees' : page === 'purchase' ? 'purchase' : 'checkin'"
      />
      <p v-if="error && !pageSkeleton" role="alert">
        {{ error }} <button class="rh-row-button" @click="load">Try again</button>
      </p>
      <template v-if="context"
        ><p v-if="message" role="status">{{ message }}</p>
        <WorkspaceDoorCheckin
          v-if="page === 'checkin'"
          :key="route.params.eventId"
          :event-id="route.params.eventId"
          :overview="overview"
          @navigate="navigate"
          @notify="message = $event" /><WorkspaceAttendees
          v-else
          :key="`attendees-${route.params.eventId}`"
          :page="page"
          :event-id="route.params.eventId"
          :overview="overview"
          @navigate="navigate"
          @notify="message = $event"
      /></template>
    </main>
  </div>
</template>
<style src="@/assets/event-workspace/isolation.css"></style>
<style src="@/assets/event-workspace/reference.css"></style>
<style src="@/assets/event-workspace/integration.css"></style>
<style src="@/assets/event-workspace/brand.css"></style>
<style src="@/assets/event-workspace/attendees.css"></style>
<style src="@/assets/event-workspace/checkin.css"></style>

<style scoped>
main[data-page-loading] > :not(header, .auth-skeleton) {
  display: none !important;
}
</style>
