<script setup>
import { isStaticMode, exitStaticMode } from '@/demo/mode'
import { resetStaticData } from '@/demo/adapter'
const reset = () => {
  if (
    window.confirm(
      'Reset your local preview? This removes only your sample events and preview changes.',
    )
  ) {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const key = localStorage.key(i)
      if (key?.startsWith('rushhour:preview:v1:') && !key.endsWith(':active'))
        localStorage.removeItem(key)
    }
    resetStaticData()
  }
}
</script>

<template>
  <div v-if="isStaticMode()" class="static-preview-controls">
    <button type="button" role="menuitem" @click="reset">Reset static data</button>
    <button type="button" role="menuitem" @click="exitStaticMode">Exit static mode</button>
  </div>
</template>
<style scoped>
.static-preview-controls {
  border-top: 1px solid var(--color-border);
}
.static-preview-controls button {
  display: flex;
  align-items: center;
  width: 100%;
  min-height: 44px;
  margin: 0;
  padding: 0 16px;
  border: 0;
  border-radius: 0;
  background: transparent;
  color: var(--color-text);
  font: inherit;
  font-size: 0.8rem;
  font-weight: 600;
  text-align: left;
  cursor: pointer;
}
.static-preview-controls button:hover {
  background: var(--color-tab-bg);
}
</style>
