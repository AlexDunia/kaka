<script setup>
import { computed, onBeforeUnmount, ref, watch } from 'vue'
import { RouterLink, useRoute, useRouter } from 'vue-router'
import MoneyAmount from '@/components/MoneyAmount.vue'
import { useWorkspacePrivacy } from '@/composables/useWorkspacePrivacy'
import { getEventPromoters, getEventPromoterReport } from '@/services/eventPromoterService'
import { operationsError } from '@/services/eventOperationsService'
import { formatMoneyMinor } from '@/utils/dashboardFormat'

const props = defineProps({ eventId: [Number, String], free: Boolean })
const route = useRoute(),
  router = useRouter()
const promoters = ref([]),
  nextNames = ref(null),
  namesLoading = ref(false),
  namesError = ref(''),
  report = ref(null),
  loading = ref(false),
  error = ref('')
const { amountsHidden } = useWorkspacePrivacy()
const params = computed(() =>
  Object.fromEntries(
    [
      'from',
      'until',
      'from_at',
      'until_at',
      'week',
      'month',
      'period',
      'currency',
      'link_page',
      'code_page',
    ]
      .filter((k) => route.query[k])
      .map((k) => [k, String(route.query[k])]),
  ),
)
let version = 0,
  controller,
  namesController,
  namesVersion = 0
const money = (value, currency) =>
  value == null
    ? 'Not yet known'
    : amountsHidden.value
      ? '••••••'
      : formatMoneyMinor(value, currency)
async function names(page = 1) {
  const request = ++namesVersion
  namesController?.abort()
  namesController = new AbortController()
  namesLoading.value = true
  namesError.value = ''
  try {
    const result = await getEventPromoters(props.eventId, page, namesController.signal)
    if (request !== namesVersion) return
    promoters.value = [
      ...new Map(
        [
          ...(page === 1 ? [] : promoters.value),
          ...result.data,
          ...(report.value ? [report.value.promoter] : []),
        ].map((p) => [p.id, p]),
      ).values(),
    ]
    nextNames.value = result.current_page < result.last_page ? result.current_page + 1 : null
  } catch (e) {
    if (request === namesVersion && e.code !== 'ERR_CANCELED') namesError.value = operationsError(e)
  } finally {
    if (request === namesVersion) namesLoading.value = false
  }
}
async function load() {
  const request = ++version
  controller?.abort()
  controller = new AbortController()
  report.value = null
  error.value = ''
  if (!route.query.promoter_id) {
    loading.value = false
    return
  }
  loading.value = true
  try {
    const result = await getEventPromoterReport(
      props.eventId,
      route.query.promoter_id,
      params.value,
      controller.signal,
    )
    if (request !== version) return
    report.value = result
    if (!promoters.value.some((p) => p.id === result.promoter.id))
      promoters.value.push(result.promoter)
  } catch (e) {
    if (request === version && e.code !== 'ERR_CANCELED') error.value = operationsError(e)
  } finally {
    if (request === version) loading.value = false
  }
}
watch(
  () => props.eventId,
  () => {
    promoters.value = []
    void names()
  },
  { immediate: true },
)
watch(() => [props.eventId, route.query.promoter_id, JSON.stringify(params.value)], load, {
  immediate: true,
})
function select(e) {
  void router.push({
    path: route.path,
    query: {
      ...route.query,
      promoter_id: e.target.value || undefined,
      link_page: undefined,
      code_page: undefined,
    },
  })
}
function page(kind, number) {
  void router.push({
    path: route.path,
    query: { ...route.query, [kind === 'links' ? 'link_page' : 'code_page']: number },
  })
}
const detail = (mode = 'combined', item = null) => ({
  path: route.path,
  query: {
    view: props.free ? 'attendees' : 'payout',
    screen: mode === 'discount' ? 'code' : mode === 'link' ? 'source' : 'person',
    tab: 'sales',
    promoter_id: route.query.promoter_id,
    attribution: mode,
    ...params.value,
    ...(item && mode === 'link' ? { link_id: item.id } : {}),
    ...(item && mode === 'discount' ? { code: item.label } : {}),
  },
})
onBeforeUnmount(() => {
  version++
  namesVersion++
  controller?.abort()
  namesController?.abort()
})
</script>

<template>
  <section class="rh-module rh33-card" aria-label="Promoter sales">
    <header class="rh-module-title rh33-section-heading">
      <div>
        <h2>
          {{ free ? 'Registrations through your promoters' : 'Sales through your promoters' }}
        </h2>
        <p>Link and code figures can overlap. Combined totals count each unit once.</p>
      </div>
    </header>
    <div class="rh33-card-pad">
      <label class="rh-field"
        ><span>Choose a promoter</span
        ><select :value="route.query.promoter_id || ''" @change="select">
          <option value="">Choose a name</option>
          <option v-for="p in promoters" :key="p.id" :value="p.id">{{ p.name }}</option>
        </select></label
      >
      <button
        v-if="nextNames"
        class="rh-button"
        type="button"
        :disabled="namesLoading"
        @click="names(nextNames)"
      >
        Load more names
      </button>
      <p v-if="namesLoading" role="status">Getting your promoters…</p>
      <p v-if="namesError" role="alert">
        {{ namesError }} <button class="rh-button" type="button" @click="names()">Try again</button>
      </p>
      <p v-if="loading" role="status">Getting these sales…</p>
      <p v-if="error" role="alert">
        {{ error }}
        <button class="rh-button" type="button" :disabled="loading" @click="load">Try again</button>
      </p>
      <p v-if="!loading && !report && !error">
        Choose a promoter to see {{ free ? 'registrations' : 'sales' }} saved to their links and
        codes. Earlier {{ free ? 'registrations' : 'purchases' }} without saved ownership remain
        unassigned.
      </p>
      <template v-if="report">
        <p>
          {{
            report.combined.period.lifetime
              ? 'All-time sales'
              : `${report.combined.period.from || 'Start'} to ${report.combined.period.until || 'now'}`
          }}
          · {{ report.combined.period.timezone }}
        </p>
        <section
          v-for="[mode, label] in [
            ['combined', free ? 'Combined registrations' : 'Combined sales'],
            ['link', 'Through their links'],
            ['discount', 'Orders using their codes'],
          ]"
          :key="mode"
          class="rhe-card"
        >
          <h3>{{ label }}</h3>
          <p v-if="!report[mode].by_currency.length">
            No completed {{ free ? 'registrations' : 'purchases' }} in this selection.
          </p>
          <dl v-for="row in report[mode].by_currency" :key="row.currency" class="rhe-ledger">
            <div>
              <dt>Retained {{ free ? 'registration' : 'ticket' }} units</dt>
              <dd>{{ row.retained_product_units }}</dd>
            </div>
            <div>
              <dt>Orders</dt>
              <dd>{{ row.orders }}</dd>
            </div>
            <div>
              <dt>Ticket revenue · {{ row.currency }}</dt>
              <dd><MoneyAmount :text="money(row.ticket_revenue_minor, row.currency)" /></dd>
            </div>
            <div>
              <dt>Discounts given · {{ row.currency }}</dt>
              <dd><MoneyAmount :text="money(row.discounts_minor, row.currency)" /></dd>
            </div>
          </dl>
          <RouterLink class="rh-text-link" :to="detail(mode)"
            >View {{ free ? 'registrations' : 'purchases' }}</RouterLink
          >
        </section>
        <section
          v-for="[kind, mode, label] in [
            ['links', 'link', 'Individual links'],
            ['codes', 'discount', 'Individual codes'],
          ]"
          :key="kind"
          class="rhe-card"
        >
          <h3>{{ label }}</h3>
          <p v-if="!report[kind].data.length">
            No completed {{ free ? 'registrations' : 'purchases' }} in this selection.
          </p>
          <div v-for="item in report[kind].data" :key="item.id" class="rhe-ledger">
            <RouterLink :to="detail(mode, item)">{{ item.label }}</RouterLink>
            <p v-for="row in item.by_currency" :key="row.currency">
              {{ row.retained_product_units }} {{ free ? 'registration' : 'ticket' }} units ·
              {{ row.orders }} orders ·
              <MoneyAmount :text="money(row.ticket_revenue_minor, row.currency)" /> ticket revenue
            </p>
          </div>
          <button
            v-if="report[kind].current_page > 1"
            class="rh-button"
            type="button"
            @click="page(kind, report[kind].current_page - 1)"
          >
            Previous
          </button>
          <button
            v-if="report[kind].current_page < report[kind].last_page"
            class="rh-button"
            type="button"
            @click="page(kind, report[kind].current_page + 1)"
          >
            Next
          </button>
        </section>
      </template>
    </div>
  </section>
</template>
