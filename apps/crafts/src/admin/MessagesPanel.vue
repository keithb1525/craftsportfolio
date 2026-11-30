<template>
  <section class="adm-card" aria-labelledby="messages-title">
    <h2 id="messages-title">Messages</h2>

    <div class="adm-toolbar">
      <label for="msg-filter">
        Show
        <select id="msg-filter" v-model="filter">
          <option value="new">Needs a reply</option>
          <option value="all">Everything</option>
        </select>
      </label>
      <button type="button" class="adm-btn adm-btn--small adm-btn--outline" :disabled="loading" @click="load">Refresh</button>
    </div>

    <p v-if="loading" role="status">Loading…</p>
    <p v-else-if="error" class="adm-error" role="alert">{{ error }}</p>

    <template v-else>
      <p v-if="!shown.length" class="adm-empty">
        {{ filter === 'new' && items.length ? 'Nothing waiting for a reply. 🎉' : 'No messages yet.' }}
      </p>

      <article
        v-for="m in shown"
        :key="m.id"
        class="adm-msg"
        :class="{ 'adm-msg--handled': m.handled }"
      >
        <div class="adm-msg-head">
          <h3>
            {{ m.subject }}
            <span v-if="!m.handled" class="adm-badge adm-badge--new">New</span>
            <span v-if="m.emailStatus === 'failed'" class="adm-badge adm-badge--warn" title="The notification email did not send. The message was still saved.">Email failed</span>
          </h3>
          <time :datetime="m.createdAt">{{ new Date(m.createdAt).toLocaleString() }}</time>
        </div>
        <p class="adm-msg-from">
          {{ m.name }} · <a :href="`mailto:${m.email}?subject=${encodeURIComponent('Re: ' + m.subject)}`">{{ m.email }}</a>
        </p>
        <p class="adm-msg-body">{{ m.message }}</p>
        <div class="adm-msg-actions">
          <button type="button" class="adm-btn adm-btn--small adm-btn--outline" :disabled="busyId === m.id" @click="toggleHandled(m)">
            {{ m.handled ? 'Mark as not replied' : 'Mark as replied' }}
          </button>
          <button type="button" class="adm-btn adm-btn--small adm-btn--danger" :disabled="busyId === m.id" @click="remove(m)">Delete</button>
        </div>
      </article>

      <p v-if="actionError" class="adm-error" role="alert">{{ actionError }}</p>

      <div v-if="nextCursor">
        <button type="button" class="adm-btn adm-btn--outline" :disabled="loadingMore" @click="loadMore">
          {{ loadingMore ? 'Loading…' : 'Load older messages' }}
        </button>
      </div>
    </template>
  </section>
</template>

<script setup>
import { ref, computed, onMounted } from 'vue'
import { listSubmissions, setHandled, deleteSubmission } from './api.js'

const items = ref([])
const nextCursor = ref(null)
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const actionError = ref('')
const busyId = ref(null)
const filter = ref('new')

const shown = computed(() => (filter.value === 'new' ? items.value.filter(m => !m.handled) : items.value))

async function load() {
  loading.value = true
  error.value = ''
  actionError.value = ''
  try {
    const page = await listSubmissions()
    items.value = page.items
    nextCursor.value = page.nextCursor
  } catch (err) {
    error.value = err.message
  } finally {
    loading.value = false
  }
}

async function loadMore() {
  loadingMore.value = true
  actionError.value = ''
  try {
    const page = await listSubmissions({ cursor: nextCursor.value })
    items.value = [...items.value, ...page.items]
    nextCursor.value = page.nextCursor
  } catch (err) {
    actionError.value = err.message
  } finally {
    loadingMore.value = false
  }
}

async function toggleHandled(m) {
  busyId.value = m.id
  actionError.value = ''
  try {
    const updated = await setHandled(m.id, !m.handled)
    items.value = items.value.map(x => (x.id === m.id ? updated : x))
  } catch (err) {
    actionError.value = err.message
  } finally {
    busyId.value = null
  }
}

async function remove(m) {
  if (!window.confirm(`Delete the message "${m.subject}" from ${m.name}? This can't be undone.`)) return
  busyId.value = m.id
  actionError.value = ''
  try {
    await deleteSubmission(m.id)
    items.value = items.value.filter(x => x.id !== m.id)
  } catch (err) {
    actionError.value = err.message
  } finally {
    busyId.value = null
  }
}

onMounted(load)
</script>
