<script setup>
import { apiUrl } from '@/api/axios'
const loginWithGoogle = () => {
  window.location.assign(apiUrl('/auth/google'))
}
</script>

<template>
  <div class="login-form">
    <h2 class="login-form__title">Welcome back</h2>
    <div class="login-form__form">
      <button type="button" class="login-form__google" @click="loginWithGoogle">
        <span>Continue with Google</span>
      </button>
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
