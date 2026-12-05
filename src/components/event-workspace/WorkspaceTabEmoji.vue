<script setup>
import AuthenticatedEmoji from '@/components/AuthenticatedEmoji.vue'

defineProps({ name: { type: String, required: true } })
</script>

<template>
  <span class="rh-promotion-tab-motion" aria-hidden="true">
    <AuthenticatedEmoji :name="name" class="rh-promotion-tab-emoji" />
  </span>
</template>
