<script setup>
import { pngIconUrl } from '@/constants/pngIcons'
defineProps({ name: { type: String, required: true } })
</script>

<template>
  <img
    class="rh-auth-emoji"
    :src="pngIconUrl(name)"
    width="20"
    height="20"
    alt=""
    aria-hidden="true"
  />
</template>

<style scoped>
.rh-auth-emoji {
  display: inline-block;
  width: var(--rh-auth-artwork-size, 20px);
  height: var(--rh-auth-artwork-size, 20px);
  flex: none;
  object-fit: contain;
  vertical-align: -0.2em;
  margin-inline-end: var(--ds-space-8);
}
@media print {
  .rh-auth-emoji {
    animation: none !important;
    opacity: 1 !important;
    transform: none !important;
  }
}
</style>
