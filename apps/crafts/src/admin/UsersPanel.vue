<template>
  <div class="workshop admin-users">
    <section class="adm-card" aria-labelledby="users-heading">
      <p class="workshop-kicker">Site access</p>
      <div class="users-heading">
        <h2 id="users-heading">Users</h2>
        <button type="button" class="adm-btn workshop-outline" :disabled="loading || saving || !!review" @click="load()">Refresh list</button>
      </div>
      <p>Everyone listed has the same role: <strong>Admin</strong>. Only invite people you trust to manage this site and invite others.</p>
      <p v-if="loading" role="status">{{ users.length ? 'Updating the list…' : 'Loading admins…' }}</p>
      <p v-if="listError" class="adm-error" role="alert">{{ listError }}</p>
      <p v-if="ready && !users.length && !listError && !loading" class="adm-empty">No users on this page.</p>
      <ul v-if="users.length" class="user-list">
        <li v-for="user in users" :key="user.id" class="user-row">
          <div class="user-identity">
            <strong>{{ user.email || 'No email on file' }}</strong>
            <span v-if="user.isCurrent" class="user-you"> (you)</span>
            <p class="adm-hint">Admin · {{ labels[user.status] || 'Unavailable' }}</p>
          </div>
          <button
            v-if="user.canResend" type="button" class="adm-btn workshop-outline"
            :aria-label="'Resend invitation to ' + user.email"
            :disabled="loading || saving || !!review || !!listError" @click="reviewResend(user, $event)"
          >Resend invitation</button>
        </li>
      </ul>
      <button
        v-if="nextCursor" type="button" class="adm-btn workshop-outline"
        :disabled="loading || saving || !!review" @click="load(nextCursor)"
      >Load more users</button>
      <p v-if="ready" class="adm-hint">To disable an account, use the AWS Cognito console.</p>
    </section>

    <section v-if="ready" class="adm-card" aria-labelledby="invite-heading">
      <h2 id="invite-heading">Invite an admin</h2>
      <p>The invitation includes a temporary password. They’ll choose a new one when they first sign in.</p>
      <form v-if="!review" class="adm-form" @submit.prevent="reviewInvite">
        <label for="invite-admin-email">
          <span>Email address</span>
          <input id="invite-admin-email" v-model.trim="email" ref="emailField" maxlength="128"
            type="email" inputmode="email" autocapitalize="none" spellcheck="false"
            :disabled="saving || loading || !!listError" required />
        </label>
        <button class="adm-btn send-action" type="submit" :disabled="saving || loading || !!listError">Review invitation</button>
      </form>
      <div v-else class="invite-review" role="group" aria-labelledby="confirm-invitation-heading">
        <h3 id="confirm-invitation-heading">{{ review.id ? 'Resend invitation?' : 'Send invitation?' }}</h3>
        <p>Recipient: <strong>{{ review.email }}</strong></p>
        <p>{{ review.id ? 'This replaces the previous temporary password.' : 'This gives the recipient full Crafts admin access.' }}</p>
        <div class="review-actions">
          <button type="button" class="adm-btn" :disabled="saving" @click="submit">
            {{ saving ? 'Requesting email…' : review.id ? 'Resend invitation' : 'Send invitation' }}
          </button>
          <button ref="cancel" type="button" class="adm-btn workshop-outline" :disabled="saving" @click="cancelReview()">Cancel</button>
        </div>
      </div>
      <p v-if="notice" class="adm-ok feedback" role="status">{{ notice }}</p>
      <p v-if="actionError" class="adm-error feedback" role="alert">{{ actionError }}</p>
    </section>
  </div>
</template>

<script setup>
import { nextTick, onMounted, ref } from 'vue'
import { inviteAdminUser, listAdminUsers, resendAdminInvite } from './api.js'

const labels = {
  active: 'Active', invited: 'Invitation pending', disabled: 'Disabled',
  'reset-required': 'Password reset needed', unavailable: 'Unavailable',
}
const users = ref([])
const nextCursor = ref(null)
const email = ref('')
const emailField = ref(null)
const cancel = ref(null)
const review = ref(null)
const ready = ref(false)
const loading = ref(false)
const saving = ref(false)
const listError = ref('')
const actionError = ref('')
const notice = ref('')
let returnFocus = null

async function load(cursor) {
  if (loading.value) return
  loading.value = true
  listError.value = ''
  try {
    const page = await listAdminUsers({ cursor })
    const all = cursor ? [...users.value, ...page.items] : page.items
    users.value = [...new Map(all.map(user => [user.id, user])).values()]
    nextCursor.value = page.nextCursor
    ready.value = true
  } catch (err) {
    listError.value = err.message || 'Could not load users.'
  } finally {
    loading.value = false
  }
}

async function beginReview(selection, event) {
  actionError.value = ''
  notice.value = ''
  returnFocus = event?.currentTarget
  review.value = selection
  await nextTick()
  cancel.value?.focus()
}
const reviewInvite = event => beginReview({ email: email.value.trim().toLowerCase() }, event)
const reviewResend = (user, event) => beginReview({ id: user.id, email: user.email }, event)

async function cancelReview() {
  review.value = null
  actionError.value = ''
  await nextTick()
  if (returnFocus?.isConnected && returnFocus.tagName === 'BUTTON') returnFocus.focus()
  else emailField.value?.focus()
}

async function submit() {
  if (!review.value || saving.value) return
  const { id, email: to } = review.value
  actionError.value = ''
  saving.value = true
  try {
    if (id) await resendAdminInvite(id, to)
    else await inviteAdminUser(to)
    review.value = null
    if (!id) email.value = ''
    notice.value = `Cognito accepted the invitation request for ${to}.`
    await load()
  } catch (err) {
    // Delivery may have happened before a timeout. Close review and reload so
    // no one can immediately repeat the previous request on stale data.
    review.value = null
    actionError.value = err.message || 'Could not request the invitation.'
    await load()
  } finally {
    saving.value = false
    await nextTick()
    emailField.value?.focus()
  }
}

onMounted(() => load())
</script>

<style scoped>
.users-heading, .user-row, .review-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .65rem;
}
.user-list { list-style: none; margin: 0 0 .75rem; padding: 0; }
.user-row { border-top: 1px solid #ded5c3; padding: .9rem 0; }
.user-row:last-child { border-bottom: 1px solid #ded5c3; }
.user-identity { min-width: 0; overflow-wrap: anywhere; }
.user-you { font-size: .85rem; }
.send-action { align-self: start; }
.invite-review { border: 1px solid #ded5c3; border-radius: .75rem; padding: 1rem; }
.invite-review strong, .feedback { overflow-wrap: anywhere; }
.review-actions { justify-content: start; }
.feedback { margin-top: .8rem; }
@media (max-width: 460px) {
  .admin-users .adm-card { padding: 1.15rem; }
}
</style>
