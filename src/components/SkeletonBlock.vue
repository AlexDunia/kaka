<script setup>
defineProps({ shape: { type: String, default: 'text' } })
</script>

<template>
  <span class="rh-skeleton-block" :class="`rh-skeleton-block--${shape}`" aria-hidden="true" />
</template>

<style scoped>
.rh-skeleton-block {
  display: block;
  position: relative;
  overflow: hidden;
  width: 100%;
  height: 14px;
  border-radius: 6px;
  background: color-mix(in srgb, var(--color-text, #182337) 6%, transparent);
}
.rh-skeleton-block::after {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(
    100deg,
    transparent 15%,
    color-mix(in srgb, var(--color-surface, #fff) 65%, transparent) 50%,
    transparent 85%
  );
  transform: translateX(-100%);
  animation: rh-element-shimmer 1.6s ease-in-out infinite;
}
.rh-skeleton-block--heading {
  width: min(340px, 85%);
  height: 24px;
}
.rh-skeleton-block--label {
  width: min(160px, 70%);
}
.rh-skeleton-block--text {
  width: 85%;
}
.rh-skeleton-block--short {
  width: 55%;
  height: 12px;
}
.rh-skeleton-block--value {
  width: 54px;
  height: 28px;
}
.rh-skeleton-block--button {
  width: 170px;
  height: 44px;
}
.rh-skeleton-block--input {
  height: 50px;
}
.rh-skeleton-block--textarea {
  height: 180px;
}
.rh-skeleton-block--image {
  height: 190px;
}
.rh-skeleton-block--chart {
  height: 230px;
}
.rh-skeleton-block--avatar {
  width: 64px;
  height: 64px;
  border-radius: 50%;
}
.rh-skeleton-block--qr {
  width: 180px;
  height: 180px;
}
@keyframes rh-element-shimmer {
  to {
    transform: translateX(100%);
  }
}
@media (prefers-reduced-motion: reduce) {
  .rh-skeleton-block::after {
    animation: none;
    display: none;
  }
}
</style>
