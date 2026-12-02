<script setup>
import { ref, watch, onBeforeUnmount } from 'vue'
import { getAttendees, operationsError } from '@/services/eventOperationsService'
import { useMinimumLoading } from '@/composables/useMinimumLoading'
import SkeletonTableRows from '@/components/SkeletonTableRows.vue'
import WorkspaceDiscountIcon from './WorkspaceDiscountIcon.vue'
const props = defineProps({ eventId: [String, Number], discount: Object })
const emit = defineEmits(['navigate'])
const rows = ref([]),
  loading = ref(false),
  error = ref('')
const pagination = ref({ current_page: 1, last_page: 1, total: 0 })
const skeleton = useMinimumLoading(loading)
let version = 0
async function load(page = 1) {
  const request = ++version
  loading.value = true
  error.value = ''
  rows.value = []
  try {
    const result = await getAttendees(props.eventId, {
      source: 'discount',
      discount_id: props.discount.id,
      page,
      per_page: 30,
    })
    if (request !== version) return
    rows.value = result.data
    pagination.value = result
  } catch (err) {
    if (request === version)
      error.value = operationsError(err, 'We couldn’t load your guest list. Please try again.')
  } finally {
    if (request === version) loading.value = false
  }
}
watch(
  () => [props.eventId, props.discount.id],
  () => load(),
  { immediate: true },
)
onBeforeUnmount(() => version++)
function destination(guest) {
  return {
    view: 'purchase',
    order: guest.order_item.order.public_id,
    guest: String(guest.id),
    returnDiscount: props.discount.code,
  }
}
const href = (guest) => `?${new URLSearchParams(destination(guest))}`
</script>
<template>
  <section class="rh35-detail-panel rh-discount-guests" aria-labelledby="discount-guests-heading">
    <div class="rh-card-heading rh-card-heading--stacked rh-card-heading--inset">
      <h2 id="discount-guests-heading">
        <WorkspaceDiscountIcon name="people" />Guests in purchases with this discount
      </h2>
      <p>
        These purchases used {{ discount.code }}. View a purchase to see its tickets and guests.
      </p>
    </div>
    <p v-if="error" class="rh-note" role="alert">
      {{ error }}
      <button class="rh-row-button" @click="load(pagination.current_page)">Try again</button>
    </p>
    <div class="rh-table-scroll" :aria-busy="loading">
      <table class="rh-data-table">
        <caption class="rh-sr">
          Guests in completed purchases using
          {{
            discount.code
          }}
        </caption>
        <thead>
          <tr>
            <th>Guest</th>
            <th>Ticket</th>
            <th>Check-in</th>
            <th>Purchase</th>
          </tr>
        </thead>
        <SkeletonTableRows v-if="skeleton" :columns="4" :rows="3" />
        <tbody v-else-if="!error">
          <tr v-for="guest in rows" :key="guest.id">
            <td>
              {{ guest.name || 'Guest name not added'
              }}<small>{{ guest.email || 'No email added' }}</small>
            </td>
            <td>{{ guest.order_item.ticket_name }}</td>
            <td>
              {{ guest.inside ? 'Checked in' : guest.entries > 0 ? 'Checked out' : 'Not arrived' }}
            </td>
            <td>
              <a
                class="rh-row-button"
                :href="href(guest)"
                @click.prevent="emit('navigate', destination(guest))"
                >View purchase</a
              >
            </td>
          </tr>
          <tr v-if="!rows.length">
            <td colspan="4">
              {{
                discount.used > 0
                  ? 'No guests to show for this code.'
                  : 'No one has bought tickets with this code yet.'
              }}
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <nav v-if="pagination.last_page > 1" class="rh-form-actions" aria-label="Discount guest pages">
      <button
        class="rh-button rh-button-outline"
        :disabled="loading || pagination.current_page <= 1"
        @click="load(pagination.current_page - 1)"
      >
        Previous
      </button>
      <span
        >Page {{ pagination.current_page }} of {{ pagination.last_page }} ·
        {{ pagination.total }} guests</span
      >
      <button
        class="rh-button rh-button-outline"
        :disabled="loading || pagination.current_page >= pagination.last_page"
        @click="load(pagination.current_page + 1)"
      >
        Next
      </button>
    </nav>
  </section>
</template>
<style scoped>
.rh-discount-guests th {
  text-transform: none;
}
.rh-discount-guests .rh-table-scroll {
  margin-top: var(--ds-space-24);
}
.rh-discount-guests td small {
  display: block;
  color: var(--ds-color-text-secondary);
  overflow-wrap: anywhere;
}
.rh-discount-guests nav {
  margin-top: var(--ds-space-24);
  flex-wrap: wrap;
}
</style>
