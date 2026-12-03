<script setup>
import { computed } from 'vue'

const props = defineProps({
  discount: { type: Object, required: true },
  eventName: String,
  tickets: { type: Array, required: true },
})
const selectedTickets = computed(() => {
  if (props.discount.eligible.includes('all')) return 'all tickets'
  const names = props.discount.eligible
    .map((key) => props.tickets.find((ticket) => ticket.key === String(key))?.label)
    .filter(Boolean)
  return `${new Intl.ListFormat('en-GB', { style: 'long', type: 'conjunction' }).format(names)} tickets`
})
const date = (value, options = { day: 'numeric', month: 'long', year: 'numeric' }) =>
  new Intl.DateTimeFormat('en-GB', { ...options, timeZone: 'UTC' }).format(
    new Date(`${value}T12:00:00Z`),
  )
const dateCondition = computed(() => {
  const { start, end } = props.discount
  if (!start && !end) return null
  if (!end) return { prefix: 'from', first: date(start) }
  if (!start) return { prefix: 'until', first: date(end) }
  if (start === end) return { prefix: 'on', first: date(start) }
  const sameYear = start.slice(0, 4) === end.slice(0, 4)
  const sameMonth = start.slice(0, 7) === end.slice(0, 7)
  const startOptions = sameMonth
    ? { day: 'numeric' }
    : sameYear
      ? { day: 'numeric', month: 'long' }
      : undefined
  return { prefix: 'from', first: date(start, startOptions), last: date(end) }
})
</script>

<template>
  <span class="discount-caption">
    <span class="caption-paragraph"
      >You created discount code
      <span class="caption-pink caption-semibold">{{ discount.code }}</span> for
      <strong>{{ eventName }}</strong
      ><template v-if="discount.partner">
        with <em class="caption-pink caption-bold">{{ discount.partner }}</em></template
      >.</span
    >
    <span class="caption-paragraph"
      >Guests get <span class="caption-pink caption-semibold">{{ discount.value }}% off</span>
      {{ ' ' }}<em>{{ selectedTickets }}</em
      ><template v-if="dateCondition">
        {{ ' ' }}{{ dateCondition.prefix }} <strong>{{ dateCondition.first }}</strong
        ><template v-if="dateCondition.last">
          to <strong>{{ dateCondition.last }}</strong></template
        ></template
      >. Only
      <strong>{{ discount.limit }} {{ Number(discount.limit) === 1 ? 'order' : 'orders' }}</strong>
      can use this code.<template v-if="!discount.end"> There’s no end date.</template></span
    >
  </span>
</template>

<style scoped>
.discount-caption {
  font-size: inherit;
  font-weight: var(--ds-weight-regular);
}
.caption-paragraph {
  display: block;
}
.caption-paragraph + .caption-paragraph {
  margin-top: 1em;
}
.discount-caption :is(span, strong, em) {
  font-size: inherit;
}
.discount-caption strong,
.discount-caption .caption-bold {
  font-weight: 800;
}
.discount-caption em {
  font-weight: inherit;
  font-style: italic;
}
.discount-caption .caption-pink {
  color: var(--ds-color-brand);
}
.discount-caption .caption-semibold {
  font-weight: 700;
}
</style>
