import './utils/clearLegacyDemoData'
import './assets/main.css'

import { createApp } from 'vue'
import { createPinia } from 'pinia'

import App from './App.vue'
import router from './router'
import { useAuthStore } from './stores/auth'
import './styles/design-tokens.css'
import './styles/design-system.css'
import './styles/form-field-icons.css'
import './styles/png-icon-motion.css'
import './styles/interaction-feedback.css'
import './styles/popup-motion.css'
import './styles/event-cards.css'
import './styles/authenticated-layout.css'
import './styles/workspace-card-headings.css'
import './styles/hero-tabs.css'

const app = createApp(App)

app.use(createPinia())
void useAuthStore().initialize()
app.use(router)

router.isReady().then(() => {
  app.mount('#app')
})
