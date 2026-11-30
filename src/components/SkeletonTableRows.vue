<script setup>
import SkeletonBlock from './SkeletonBlock.vue'
defineProps({ columns: { type: Number, default: 4 }, rows: { type: Number, default: 4 } })
</script>

<template>
  <tbody aria-hidden="true" class="rh-skeleton-rows">
    <tr v-for="row in rows" :key="row">
      <td v-for="cell in columns" :key="cell">
        <SkeletonBlock shape="label" /><SkeletonBlock v-if="cell === 1" shape="short" />
      </td>
    </tr>
  </tbody>
</template>

<style scoped>
.rh-skeleton-rows td {
  padding-block: 24px;
}
.rh-skeleton-rows td > :not(:first-child) {
  margin-top: 12px;
}
</style>
