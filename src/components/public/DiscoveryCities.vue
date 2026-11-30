<script setup>
defineEmits(['select'])
const asset = (path) => `${import.meta.env.BASE_URL}${path}`
</script>
<template>
  <section aria-labelledby="cities-title" class="section cities-section" id="cities">
    <div class="container">
      <div class="section-head">
        <div><h2 id="cities-title">Where are you going out?</h2></div>
      </div>
      <div class="city-grid">
        <button
          aria-label="Explore events in Lagos"
          class="city-card"
          @click="$emit('select', 'Lagos')"
          type="button"
        >
          <img
            alt="Illustrated Lagos skyline with moving traffic"
            loading="lazy"
            :src="asset('images/public/6acb12ad24f068.svg')"
          /><span class="city-info"
            ><strong>Lagos</strong><span aria-hidden="true" class="arrow"></span
          ></span></button
        ><button
          aria-label="Explore events in Abuja"
          class="city-card"
          @click="$emit('select', 'Abuja')"
          type="button"
        >
          <img
            alt="Illustrated Abuja landmark district with moving traffic"
            loading="lazy"
            :src="asset('images/public/e28236e6091205.svg')"
          /><span class="city-info"
            ><strong>Abuja</strong><span aria-hidden="true" class="arrow"></span
          ></span></button
        ><button
          aria-label="Explore events in Ibadan"
          class="city-card"
          @click="$emit('select', 'Ibadan')"
          type="button"
        >
          <img
            alt="Illustrated Ibadan hills and city streets with moving traffic"
            loading="lazy"
            :src="asset('images/public/efa8618cb80eb9.svg')"
          /><span class="city-info"
            ><strong>Ibadan</strong><span aria-hidden="true" class="arrow"></span
          ></span>
        </button>
      </div>
    </div>
  </section>
</template>
