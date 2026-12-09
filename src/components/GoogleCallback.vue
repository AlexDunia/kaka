<script setup>
import { onMounted } from 'vue'
import { useRouter, useRoute } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { safeAuthDestination, takeAuthDestination } from '@/utils/authDestination'

const router = useRouter()
const authStore = useAuthStore()
const route = useRoute()

onMounted(async () => {
  const urlParams = new URLSearchParams(window.location.search)
  const error = urlParams.get('error')

  if (error) {
    await router.replace(`/login?error=${encodeURIComponent(error)}`)
    return
  }

  try {
    const authenticatedUser = await authStore.initialize({ force: true })
    if (!authenticatedUser || !authStore.isAuthenticated) {
      await router.replace('/login?error=session_not_established')
      return
    }

    const remembered = takeAuthDestination()
    const destination = safeAuthDestination(route.query.redirect) || remembered
    if (destination) {
      await router.replace(destination)
      return
    }
    if (authenticatedUser?.role === 'admin') {
      await router.replace('/admin')
      return
    }

    await router.replace('/dashboard')
  } catch {
    await router.replace('/login?error=session_not_established')
  }
})
</script>

<template>
  <div style="display: flex; justify-content: center; align-items: center; height: 100vh">
    <div style="text-align: center">
      <h2>Getting your account ready...</h2>
      <p>You’ll continue in a moment.</p>
    </div>
  </div>
</template>
