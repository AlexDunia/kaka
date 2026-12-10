<script setup>
import { startStaticMode } from '@/demo/mode'
import { apiUrl } from '@/api/axios'
import { ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import {
  safeAuthDestination,
  rememberAuthDestination,
  takeAuthDestination,
} from '@/utils/authDestination'
const route = useRoute(),
  router = useRouter(),
  auth = useAuthStore()
const email = ref(''),
  password = ref(''),
  error = ref(''),
  loading = ref(false)
if (route.query.redirect != null) rememberAuthDestination(route.query.redirect)
const loginWithGoogle = () => {
  if (loading.value) return
  loading.value = true
  const destination = safeAuthDestination(route.query.redirect) || takeAuthDestination()
  rememberAuthDestination(destination)
  window.location.assign(
    apiUrl('/auth/google') +
      (destination ? `?${new URLSearchParams({ redirect: destination })}` : ''),
  )
}
function loginStatic() {
  if (loading.value) return
  try {
    startStaticMode()
  } catch {
    error.value = 'Allow browser storage to open the local preview, then try again.'
  }
}
async function login() {
  if (loading.value) return
  loading.value = true
  error.value = ''
  try {
    const user = await auth.login(email.value, password.value)
    password.value = ''
    await router.replace(takeAuthDestination() || (user.role === 'admin' ? '/admin' : '/dashboard'))
  } catch (e) {
    error.value = e.message
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <div class="login-form">
    <h2 class="login-form__title">Welcome back</h2>
    <div class="login-form__form">
      <p v-if="error || route.query.error" class="login-form__error" role="alert">
        {{
          error || 'We couldn’t log you in with Google. Try again, or use your email and password.'
        }}
      </p>
      <button type="button" class="login-form__google" :disabled="loading" @click="loginWithGoogle">
        <span>Continue with Google</span>
      </button>
      <button
        type="button"
        class="login-form__google login-form__static"
        :disabled="loading"
        @click="loginStatic"
      >
        Continue with static
      </button>
      <p class="login-form__preview-note">
        Try the app with sample events. Changes stay in this browser.
      </p>
      <form @submit.prevent="login">
        <div class="login-form__field">
          <label for="login-email" class="login-form__label">Email address</label>
          <input
            id="login-email"
            v-model="email"
            class="login-form__input"
            type="email"
            autocomplete="username"
            required
            maxlength="255"
          />
        </div>
        <div class="login-form__field">
          <label for="login-password" class="login-form__label">Password</label>
          <input
            id="login-password"
            v-model="password"
            class="login-form__input"
            type="password"
            autocomplete="current-password"
            required
          />
        </div>
        <button class="login-form__submit" type="submit" :disabled="loading">
          {{ loading ? 'Logging you in…' : 'Log in' }}
        </button>
      </form>
      <p class="login-form__forgot">
        <RouterLink class="login-form__forgot-link" to="/forgot-password"
          >Forgot password?</RouterLink
        >
      </p>
      <p class="login-form__register">
        <RouterLink class="login-form__register-link" to="/register">Create an account</RouterLink>
      </p>
    </div>
  </div>
</template>

<style scoped>
.login-form {
  max-width: 400px;
  margin: 0 auto;
}

.login-form__title {
  margin-bottom: 1.5rem;
  font-size: 1.5rem;
  text-align: center;
}

.login-form__error {
  background-color: rgba(255, 77, 77, 0.2);
  color: var(--error);
  padding: 0.75rem;
  border-radius: 6px;
  margin-bottom: 1rem;
  font-size: 0.9rem;
}

.login-form__field {
  margin-bottom: 1.25rem;
}

.login-form__label {
  display: block;
  margin-bottom: 0.5rem;
  font-size: 0.9rem;
  color: var(--color-muted);
}

.login-form__input {
  width: 100%;
  min-height: 44px;
  padding: 11px 14px;
  border-radius: 12px;
  transition: border-color 0.3s ease;
}

.login-form__input:focus {
  border-color: var(--primary);
}

.login-form__forgot {
  text-align: right;
  margin-bottom: 1.5rem;
}

.login-form__forgot-link {
  background: none;
  border: none;
  color: var(--primary);
  cursor: pointer;
  font-size: 0.85rem;
  padding: 0;
  text-decoration: underline;
}

.login-form__submit {
  color: var(--color-on-action);
  width: 100%;
  padding: 0.75rem;
  font-weight: bold;
  margin-bottom: 1.5rem;
}

.login-form__submit:disabled {
  opacity: 0.7;
  cursor: not-allowed;
}

.login-form__register {
  text-align: center;
  font-size: 0.9rem;
  color: var(--color-muted);
}

.login-form__register-link {
  background: none;
  border: none;
  color: var(--primary);
  cursor: pointer;
  text-decoration: underline;
  padding: 0;
  margin-left: 0.5rem;
}

/* Add styles for the new elements */
.login-form__divider {
  display: flex;
  align-items: center;
  text-align: center;
  margin: 1.5rem 0;
  color: var(--color-muted);
}

.login-form__divider::before,
.login-form__divider::after {
  content: '';
  flex: 1;
  border-bottom: 1px solid color-mix(in srgb, #ddd 55%, transparent);
}

.login-form__divider span {
  padding: 0 1rem;
  font-size: 0.875rem;
}

.login-form__google {
  width: 100%;
  padding: 0.75rem;
  border: 1px solid color-mix(in srgb, #ddd 55%, transparent);
  border-radius: 4px;
  background: var(--color-surface);
  color: var(--color-text);
  font-size: 1rem;
  cursor: pointer;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 0.75rem;
  transition: all 0.2s;
}

.login-form__static {
  margin-top: 0.75rem;
}

.login-form__preview-note {
  margin: 0.75rem 0 1.25rem;
  color: var(--color-muted);
  font-size: 0.85rem;
}

.login-form__google:hover {
  background: var(--color-surface);
  border-color: color-mix(in srgb, #bbb 55%, transparent);
}

.login-form__google:active {
  transform: scale(0.98);
}

.login-form__google svg {
  flex-shrink: 0;
}
</style>
