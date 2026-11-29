<script setup>
import PublicEventSearch from './PublicEventSearch.vue'
const asset = (path) => `${import.meta.env.BASE_URL}${path}`
</script><template><section class="hero rh-discovery-hero" aria-labelledby="hero-title">
  <div class="container hero-grid">
    <div class="hero-copy">
      <h1 id="hero-title">Find your kind of <span>event.</span></h1>
      <p class="hero-lede">Good music, great people and plans worth stepping out for.</p>
      <PublicEventSearch :discovery="true" />
    </div>
  </div>
  <figure class="rh-discovery-photo" aria-label="People enjoying live music, game nights and food events">
    <img :src="asset('images/public/821e588b91a7e6.png')" alt="People enjoying a concert, playing games together and sharing food at social events" fetchpriority="high" decoding="async"/>
  </figure>
</section></template>


<style scoped>
@media (max-width: 760px) {
  #app .public-site .rh-discovery-hero .hero-copy {
    align-items: stretch;
    text-align: left;
  }
  #app .public-site .rh-discovery-hero h1 {
    font-size: clamp(32px, 8vw, 44px);
    letter-spacing: -1px;
    max-width: 15ch;
  }
  #app .public-site .rh-discovery-hero .hero-lede {
    margin-top: var(--ds-space-16);
    max-width: 34ch;
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search) {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--ds-space-12);
    padding: 0;
    border: 0;
    background: transparent;
    box-shadow: none;
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search label:not(.visually-hidden)) {
    min-height: 48px;
    padding: 0 var(--ds-space-12);
    border: 1px solid var(--ds-color-border-control);
    border-radius: var(--ds-radius-control);
    background: var(--ds-color-surface);
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search input) {
    font: 400 16px/1.4 var(--ds-font-body);
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search select) {
    width: 100%;
    max-width: none;
    min-width: 0;
    min-height: 48px;
    margin: 0;
    padding: var(--ds-space-12);
    border: 1px solid var(--ds-color-border-control);
    border-radius: var(--ds-radius-control);
    font: 400 16px/1.4 var(--ds-font-body);
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search .btn) {
    width: 100%;
    min-height: 48px;
    margin: 0;
  }
  #app .public-site .rh-discovery-hero :deep(.hero-search :is(label:focus-within, select:focus-visible)) {
    outline: 2px solid var(--ds-color-focus) !important;
    outline-offset: 2px;
  }
}
</style>
