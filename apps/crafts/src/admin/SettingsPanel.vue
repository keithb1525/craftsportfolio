<template>
  <section class="adm-card" aria-labelledby="settings-title">
    <h2 id="settings-title">Contact settings</h2>

    <p v-if="loading" role="status">Loading…</p>
    <p v-else-if="loadError" class="adm-error" role="alert">
      {{ loadError }} <button type="button" class="adm-btn adm-link" @click="load">Try again</button>
    </p>

    <form v-else class="adm-form" @submit.prevent="save" novalidate>
      <div class="adm-field adm-check">
        <input id="set-open" v-model="form.open" type="checkbox" :disabled="saving" />
        <div>
          <label for="set-open">Accept messages from the contact form</label>
          <p class="adm-hint">
            {{ form.open ? 'Visitors can send you messages.' : 'The form is hidden and visitors see the message below instead.' }}
          </p>
        </div>
      </div>

      <div class="adm-field">
        <label for="set-closed">Message shown when the form is closed</label>
        <textarea id="set-closed" v-model="form.closedMessage" rows="3" maxlength="500" :aria-invalid="bad('closedMessage')" :disabled="saving"></textarea>
        <p class="adm-hint">{{ form.closedMessage.length }} / 500</p>
      </div>

      <div class="adm-field">
        <label for="set-recipients">Who receives new messages by email</label>
        <textarea id="set-recipients" v-model="recipientsText" rows="4" spellcheck="false" :aria-invalid="bad('recipients')" :disabled="saving"></textarea>
        <p class="adm-hint">One email address per line, up to 10.</p>
      </div>

      <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
      <p v-if="saved" class="adm-ok" role="status">Saved.</p>

      <div>
        <button type="submit" class="adm-btn" :disabled="saving">{{ saving ? 'Saving…' : 'Save settings' }}</button>
      </div>

      <p v-if="updatedLine" class="adm-hint">{{ updatedLine }}</p>
    </form>
  </section>
</template>

<script setup>
import { ref, reactive, computed, onMounted } from 'vue'
import { getSettings, saveSettings } from './api.js'

// Same rule the server applies (the server is the one that enforces it).
const EMAIL_RE = /^[^\s@<>,;"]+@[^\s@<>,;"]+\.[^\s@<>,;"]+$/

const loading = ref(true)
const loadError = ref('')
const saving = ref(false)
const saved = ref(false)
const error = ref('')
const badFields = ref([])
const updatedAt = ref(null)
const updatedBy = ref(null)

const form = reactive({ open: true, closedMessage: '' })
const recipientsText = ref('')

const bad = f => (badFields.value.includes(f) ? 'true' : undefined)

const updatedLine = computed(() =>
  updatedAt.value
    ? `Last saved ${new Date(updatedAt.value).toLocaleString()}${updatedBy.value ? ` by ${updatedBy.value}` : ''}.`
    : '',
)

function apply(s) {
  form.open = s.open
  form.closedMessage = s.closedMessage ?? ''
  recipientsText.value = (s.recipients ?? []).join('\n')
  updatedAt.value = s.updatedAt
  updatedBy.value = s.updatedBy
}

async function load() {
  loading.value = true
  loadError.value = ''
  try {
    apply(await getSettings())
  } catch (err) {
    loadError.value = err.message
  } finally {
    loading.value = false
  }
}

async function save() {
  saved.value = false
  error.value = ''
  badFields.value = []

  const recipients = [...new Set(recipientsText.value.split(/[\s,;]+/).map(s => s.trim().toLowerCase()).filter(Boolean))]
  if (!recipients.length || recipients.length > 10 || recipients.some(r => !EMAIL_RE.test(r))) {
    badFields.value = ['recipients']
    error.value = recipients.length > 10
      ? 'Use 10 email addresses or fewer.'
      : 'Enter at least one valid email address, one per line.'
    return
  }

  saving.value = true
  try {
    apply(await saveSettings({ open: form.open, closedMessage: form.closedMessage, recipients }))
    saved.value = true
  } catch (err) {
    error.value = err.message
    badFields.value = err.fields ?? []
  } finally {
    saving.value = false
  }
}

onMounted(load)
</script>
