<script setup>
import {
  BanknotesIcon,
  CalendarDaysIcon,
  ChevronDownIcon,
  ClockIcon,
  DocumentTextIcon,
  GlobeAltIcon,
  LinkIcon,
  MapPinIcon,
  TagIcon,
  TicketIcon,
  UserIcon,
  UsersIcon,
} from '@heroicons/vue/24/outline'

defineProps({ name: { type: String, required: true } })

const icons = {
  calendar: CalendarDaysIcon,
  clock: ClockIcon,
  discount: TagIcon,
  document: DocumentTextIcon,
  globe: GlobeAltIcon,
  link: LinkIcon,
  location: MapPinIcon,
  people: UsersIcon,
  ticket: TicketIcon,
  user: UserIcon,
  wallet: BanknotesIcon,
}
</script>

<template>
  <div class="create-event-icon-field">
    <component :is="icons[name]" class="field-symbol" aria-hidden="true" />
    <slot />
    <ChevronDownIcon class="select-chevron" aria-hidden="true" />
  </div>
</template>

<style scoped>
.create-event-icon-field {
  position: relative;
  min-width: 0;
  width: 100%;
  flex: 1;
}
.field-symbol,
.select-chevron {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 20px;
  height: 20px;
  color: var(--ds-color-brand);
  pointer-events: none;
}
.field-symbol {
  left: 16px;
}
.create-event-icon-field:has(textarea) .field-symbol {
  top: 16px;
  transform: none;
}
.create-event-icon-field :slotted(.field-input) {
  padding-inline-start: 50px;
}
.select-chevron {
  display: none;
  right: 12px;
}
.create-event-icon-field:has(select) .select-chevron {
  display: block;
}
.create-event-icon-field :slotted(select) {
  appearance: none;
  background-image: none !important;
  padding-inline-end: 40px;
}
</style>
