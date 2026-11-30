<script setup>
import { pngIconUrl } from '@/constants/pngIcons'

defineProps({ name: { type: String, required: true }, size: { type: Number, default: 24 } })
</script>

<template>
  <img
    class="rh-discount-icon"
    :src="pngIconUrl(name)"
    :width="size"
    :height="size"
    alt=""
    aria-hidden="true"
  />
</template>

<style scoped>
.rh-discount-icon {
  display: inline-block;
  flex: none;
  object-fit: contain;
  vertical-align: -0.18em;
  margin-inline-end: 8px;
}
</style>
