<template>
  <section class="adm-card adm-card--narrow" aria-labelledby="login-title">
    <p v-if="session.notice" class="adm-notice" role="status">{{ session.notice }}</p>

    <form v-if="step === 'RESET'" class="adm-form" @submit.prevent="submitReset">
      <h2 id="login-title">Reset password</h2>
      <label>Email <input v-model="email" type="email" autocomplete="username" required :readonly="resetSent" /></label>
      <p v-if="resetSent" role="status">If this account has a verified email, a code was sent. Check your spam folder too.</p>
      <template v-if="resetSent">
        <label>Email code <input v-model="code" inputmode="numeric" pattern="[0-9]{6}" autocomplete="one-time-code" required /></label>
        <label>New password <input v-model="newPassword" type="password" minlength="12" autocomplete="new-password" required /></label>
        <label>Confirm password <input v-model="confirm" type="password" minlength="12" autocomplete="new-password" required /></label>
      </template>
      <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
      <button class="adm-btn" :disabled="busy">{{ resetSent ? 'Save new password' : 'Send reset code' }}</button>
      <button type="button" class="adm-btn adm-link" :disabled="busy" @click="closeReset()">Back to sign in</button>
    </form>

    <!-- Step: email + password -->
    <form v-else-if="step === 'PASSWORD'" class="adm-form" @submit.prevent="submitPassword" novalidate>
      <h2 id="login-title">Sign in</h2>
      <div class="adm-field">
        <label for="adm-email">Email</label>
        <input id="adm-email" v-model="email" type="email" autocomplete="username" required :disabled="busy" />
      </div>
      <div class="adm-field">
        <label for="adm-password">Password</label>
        <input id="adm-password" v-model="password" type="password" autocomplete="current-password" required :disabled="busy" />
      </div>
      <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
      <button type="submit" class="adm-btn" :disabled="busy">{{ busy ? 'Signing in…' : 'Sign in' }}</button>
      <button type="button" class="adm-btn adm-link" :disabled="busy" @click="resetOpen = true; error = ''">Forgot password?</button>
      <p v-if="resetNotice" role="status">{{ resetNotice }}</p>
      <p class="adm-hint">Access is by invitation only. Ask the site owner if you need an account.</p>
    </form>

    <!-- Step: first sign-in, choose a new password -->
    <form v-else-if="step === 'NEW_PASSWORD_REQUIRED'" class="adm-form" @submit.prevent="submitNewPassword" novalidate>
      <h2 id="login-title">Choose a new password</h2>
      <p class="adm-hint">Your invitation password was temporary. Pick one only you know.</p>
      <div class="adm-field">
        <label for="adm-new">New password</label>
        <input id="adm-new" v-model="newPassword" type="password" autocomplete="new-password" required :disabled="busy" />
        <p class="adm-hint">At least 12 characters, with upper case, lower case and a number.</p>
      </div>
      <div class="adm-field">
        <label for="adm-confirm">Confirm new password</label>
        <input id="adm-confirm" v-model="confirm" type="password" autocomplete="new-password" required :disabled="busy" />
      </div>
      <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
      <button type="submit" class="adm-btn" :disabled="busy">{{ busy ? 'Saving…' : 'Save and sign in' }}</button>
      <button type="button" class="adm-btn adm-link" @click="cancelChallenge">Start over</button>
    </form>

    <!-- Step: authenticator app code -->
    <form v-else-if="step === 'SOFTWARE_TOKEN_MFA'" class="adm-form" @submit.prevent="submitCode" novalidate>
      <h2 id="login-title">Enter your code</h2>
      <p class="adm-hint">Open your authenticator app and enter the 6-digit code.</p>
      <div class="adm-field">
        <label for="adm-code">Code</label>
        <input id="adm-code" v-model="code" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" required :disabled="busy" />
      </div>
      <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
      <button type="submit" class="adm-btn" :disabled="busy">{{ busy ? 'Checking…' : 'Verify' }}</button>
      <button type="button" class="adm-btn adm-link" @click="cancelChallenge">Start over</button>
    </form>

    <!-- Anything else Cognito might ask for -->
    <div v-else class="adm-form">
      <h2 id="login-title">Extra setup needed</h2>
      <p>This account needs a sign-in step this page doesn't support yet. Please contact the site owner.</p>
      <button type="button" class="adm-btn" @click="cancelChallenge">Back</button>
    </div>
  </section>
</template>

<script setup>
import { ref, computed } from 'vue'
import { session, signIn, completeNewPassword, completeMfa, cancelChallenge, requestPasswordReset, confirmPasswordReset } from './session.js'

const email = ref('')
const password = ref('')
const newPassword = ref('')
const confirm = ref('')
const code = ref('')
const busy = ref(false)
const error = ref('')

const resetOpen = ref(false)
const resetSent = ref(false)
const resetNotice = ref('')
const step = computed(() => resetOpen.value ? 'RESET' : (session.status === 'challenge' ? session.challenge?.name : 'PASSWORD'))

async function run(fn) {
  busy.value = true
  error.value = ''
  try {
    await fn()
  } catch (err) {
    error.value = err.message || 'Something went wrong. Please try again.'
  } finally {
    busy.value = false
  }
}

function closeReset() {
  resetOpen.value = false
  resetSent.value = false
  error.value = ''
  code.value = ''
  newPassword.value = ''
  confirm.value = ''
}
function submitReset() {
  return run(async () => {
    if (!resetSent.value) {
      await requestPasswordReset(email.value)
      resetSent.value = true
      return
    }
    if (newPassword.value !== confirm.value) throw new Error('The passwords don’t match.')
    await confirmPasswordReset(email.value, code.value, newPassword.value)
    closeReset()
    resetNotice.value = 'Password updated. Sign in with the new password.'
  })
}

function submitPassword() {
  if (!email.value.trim() || !password.value) {
    error.value = 'Enter your email and password.'
    return
  }
  return run(async () => {
    await signIn(email.value, password.value)
    password.value = ''
  })
}

function submitNewPassword() {
  if (newPassword.value.length < 12) {
    error.value = 'Use at least 12 characters.'
    return
  }
  if (newPassword.value !== confirm.value) {
    error.value = "The two passwords don't match."
    return
  }
  return run(async () => {
    await completeNewPassword(newPassword.value)
    newPassword.value = ''
    confirm.value = ''
  })
}

function submitCode() {
  if (!/^\d{6}$/.test(code.value.trim())) {
    error.value = 'Enter the 6-digit code.'
    return
  }
  return run(async () => {
    await completeMfa(code.value)
    code.value = ''
  })
}
</script>
