<script setup></script>
<template>
  <button class="favorite-btn">
    <span>ADD TO FAVORITES</span>
  </button>
</template>

<style scoped>
.favorite-btn {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.8rem;
  width: 100%;
  max-width: 300px;
  background: var(--color-surface-soft);
  color: var(--color-text);
  border: 1px solid var(--color-border);
  border-radius: 50px;
  padding: 0.8rem 1.5rem;
  font-size: 0.95rem;
  font-weight: 600;
  cursor: pointer;
  transition: all 0.3s cubic-bezier(0.2, 0.8, 0.2, 1);
  position: relative;
  overflow: hidden;
}

.favorite-btn::before {
  content: '';
  position: absolute;
  inset: 0;
  background: linear-gradient(45deg, #e84393, #f368e0);
  opacity: 0;
  transition: opacity 0.4s ease;
}

.favorite-btn:hover {
  transform: translateY(-4px);
  box-shadow: var(--shadow-subtle);
  border-color: rgba(232, 67, 147, 0.165);
}

.favorite-btn:hover::before {
  opacity: 0.1;
}

.favorite-btn:active {
  transform: translateY(-2px);
}

.favorite-btn svg {
  position: relative;
  z-index: 1;
  transition: all 0.3s ease;
}

.favorite-btn:hover svg {
  transform: scale(1.15);
  filter: drop-shadow(0 1px 2px rgba(0, 0, 0, 0.035));
}

.favorite-btn span {
  position: relative;
  z-index: 1;
}
</style>
