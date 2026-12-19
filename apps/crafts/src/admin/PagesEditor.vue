<template>
  <section class="adm-card workshop page-workshop" aria-label="Page editor">
    <p class="workshop-kicker">Site workshop</p>
    <h2>Pages and site content</h2>
    <p>Update the public content here. Saving publishes the edits. Layout, colors, and access settings are managed separately.</p>
    <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="adm-notice" role="status">{{ notice }}</p>
    <p v-if="!content && !error" role="status">Loading…</p>
    <button v-if="!content && error" class="adm-btn" @click="load">Retry</button>
    <form v-if="content" class="adm-form" @submit.prevent="savePage">
      <label><span>Section</span>
        <select :value="page" :disabled="busy" @change="changePage">
          <option v-for="name in Object.keys(pageFields)" :key="name" :value="name">{{ labels[name] }}</option>
        </select>
      </label>
      <fieldset class="workshop-fields" :disabled="busy">
        <legend>Public copy</legend>
        <p class="adm-hint">Leave text fields blank to use the wording shown as a placeholder.</p>
        <label v-for="([key, title, max, fallback, kind]) in pageFields[page]" :key="key">
          <span>{{ title }}</span>
          <textarea v-if="max > 250 && !kind" v-model="fields[key]" :maxlength="max" rows="4" :placeholder="fallback"></textarea>
          <input v-else v-model="fields[key]" :type="kind || 'text'" :maxlength="max" :placeholder="fallback" />
        </label>
      </fieldset>
      <fieldset v-if="pageImages[page]" class="workshop-fields" :disabled="busy">
        <legend>{{ pageImages[page] }}</legend>
        <img v-if="!removePhoto && (imagePreview || savedPreview)" class="editor-page-image" :src="imagePreview || savedPreview" alt="Selected page image preview">
        <label><span>{{ fields.photoId ? 'Replace image' : 'Upload an image' }}</span>
          <input :key="fileVersion" type="file" accept="image/jpeg,image/png,image/webp" @change="chooseImage">
        </label>
        <p class="adm-hint">JPEG, PNG or WebP under 20 MB. Photos are resized and stored with the existing site photos.</p>
        <label v-if="!removePhoto && (fields.photoId || imagePreview)"><span>Image description for screen readers</span>
          <input v-model="fields.photoAlt" maxlength="160" required>
        </label>
        <label v-if="fields.photoId" class="workshop-choice">
          <input v-model="removePhoto" type="checkbox" @change="discardSelectedImage"> Remove the custom image and use the theme default
        </label>
      </fieldset>
      <fieldset v-if="page === 'faq' || page === 'about'" class="workshop-fields" :disabled="busy">
        <legend>{{ page === 'faq' ? 'FAQ questions and answers' : 'Process steps' }}</legend>
        <p class="adm-hint">The public site shows these in the order below. Remove every entry to hide the list.</p>
        <article v-for="(row, index) in entries" :key="row.key" class="editor-entry">
          <h3>{{ page === 'faq' ? 'Question' : 'Step' }} {{ index + 1 }}</h3>
          <label><span>{{ page === 'faq' ? 'Question' : 'Title' }}</span>
            <input v-model="row.first" :maxlength="page === 'faq' ? 180 : 120" required>
          </label>
          <label><span>{{ page === 'faq' ? 'Answer' : 'Description' }}</span>
            <textarea v-model="row.second" :maxlength="page === 'faq' ? 1600 : 800" rows="3" required></textarea>
          </label>
          <div class="editor-row-actions">
            <button type="button" class="adm-btn adm-btn--outline adm-btn--small" :disabled="index === 0" @click="move(index, -1)" :aria-label="`Move entry ${index + 1} up`">Move up</button>
            <button type="button" class="adm-btn adm-btn--outline adm-btn--small" :disabled="index === entries.length - 1" @click="move(index, 1)" :aria-label="`Move entry ${index + 1} down`">Move down</button>
            <button type="button" class="adm-btn adm-btn--danger adm-btn--small" @click="entries.splice(index, 1)" :aria-label="`Remove entry ${index + 1}`">Remove</button>
          </div>
        </article>
        <div class="editor-row-actions">
          <button type="button" class="adm-btn adm-btn--outline" :disabled="entries.length >= 20" @click="entries.push(row('',''))">{{ page === 'faq' ? 'Add question' : 'Add step' }}</button>
          <button v-if="page === 'faq'" type="button" class="adm-btn adm-btn--outline" @click="entries = faqRows(listDefaults.faq)">Load template questions</button>
        </div>
      </fieldset>
      <fieldset v-if="page === 'about'" class="workshop-fields" :disabled="busy">
        <legend>Materials</legend>
        <label><span>Materials, one per line (up to 30)</span><textarea v-model="materials" maxlength="2430" rows="5"></textarea></label>
      </fieldset>
      <button class="adm-btn" :disabled="busy">{{ busy ? 'Saving…' : 'Save public content' }}</button>
    </form>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import { getContent, saveContent, getEditorPhoto } from './api.js'
import { labels, listDefaults, pageFields, pageImages } from '../content/editorFields.js'

const content = ref(null)
const page = ref('home')
const fields = ref({})
const entries = ref([])
const materials = ref('')
const busy = ref(false)
const error = ref('')
const notice = ref('')
const imagePreview = ref('')
const savedPreview = ref('')
const removePhoto = ref(false)
const fileVersion = ref(0)
const savedSnapshot = ref('')
let rowId = 0
let imageVersion = 0

const row = (first, second) => ({ key: ++rowId, first, second })
const faqRows = items => items.map(({ question, answer }) => row(question, answer))
const snapshot = () => JSON.stringify([fields.value, entries.value.map(e => [e.first, e.second]), materials.value, imagePreview.value, removePhoto.value])
const dirty = computed(() => !!content.value && snapshot() !== savedSnapshot.value)
const confirmLeave = () => !busy.value && (!dirty.value || window.confirm('Leave this section without saving your changes?'))
function beforeUnload(event) { if (dirty.value || busy.value) { event.preventDefault(); event.returnValue = '' } }
defineExpose({ confirmLeave })
onBeforeRouteLeave(confirmLeave)
onMounted(() => { window.addEventListener('beforeunload', beforeUnload); load() })
onUnmounted(() => { window.removeEventListener('beforeunload', beforeUnload); imageVersion++ })

async function perform(fn) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await fn() }
  catch (err) { error.value = err.message || 'Try again.' }
  finally { busy.value = false }
}
function discardSelectedImage() { imagePreview.value = ''; fileVersion.value++ }
function fill() {
  const current = content.value.pages?.[page.value] ?? {}
  const selected = ++imageVersion
  fields.value = { ...current }
  discardSelectedImage()
  removePhoto.value = false
  savedPreview.value = ''
  if (page.value === 'faq') entries.value = faqRows(current.items ?? listDefaults.faq)
  else if (page.value === 'about') entries.value = (current.processSteps ?? listDefaults.process).map(e => row(e.title,e.description))
  else entries.value = []
  materials.value = page.value === 'about' ? (current.materials ?? listDefaults.materials).join('\n') : ''
  savedSnapshot.value = snapshot()
  if (current.photoId) void getEditorPhoto(current.photoId).then(url => {
    if (selected === imageVersion) savedPreview.value = url
  }).catch(() => {})
}
const load = () => perform(async () => { content.value = await getContent(); fill() })
function changePage(event) {
  if (!confirmLeave()) { event.target.value = page.value; return }
  page.value = event.target.value
  error.value = ''; notice.value = ''
  fill()
}
function move(index, amount) {
  const target = index + amount
  if (target < 0 || target >= entries.value.length) return
  const [entry] = entries.value.splice(index, 1)
  entries.value.splice(target, 0, entry)
}

function chooseImage(event) {
  const file = event.target.files?.[0]
  if (!file) return
  return perform(async () => {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) throw new Error('Choose a JPEG, PNG or WebP under 20 MB.')
    const bitmap = await createImageBitmap(file)
    try {
      const ratio = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(bitmap.width * ratio)); canvas.height = Math.max(1, Math.floor(bitmap.height * ratio))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'; ctx.fillRect(0,0,canvas.width,canvas.height)
      ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
      let preview
      for (const q of [0.85,0.71,0.57,0.42]) {
        preview = canvas.toDataURL('image/jpeg', q)
        if (preview.length < 1024 * 1024) break
      }
      if (!preview?.startsWith('data:image/jpeg;base64,') || preview.length >= 1024 * 1024) throw new Error('Choose a smaller image.')
      imagePreview.value = preview
      removePhoto.value = false
    } finally { bitmap.close() }
  })
}

function savePage() {
  return perform(async () => {
    const publicFields = { ...fields.value }
    delete publicFields.photoId
    delete publicFields.preview
    if (page.value === 'faq') publicFields.items = entries.value.map(e => ({ question:e.first,answer:e.second }))
    if (page.value === 'about') {
      publicFields.processSteps = entries.value.map(e => ({ title:e.first,description:e.second }))
      publicFields.materials = materials.value.split(/\r?\n/).map(s => s.trim()).filter(Boolean)
    }
    content.value = await saveContent({
      revision: content.value.revision, kind: 'page', page: page.value, fields: publicFields,
      photo: imagePreview.value ? imagePreview.value.split(',')[1] : null, removePhoto: removePhoto.value,
    })
    fill()
    notice.value = 'Public content saved.'
  })
}
</script>

<style scoped>
.page-workshop label { margin: 0; min-width: 0; }
.page-workshop label > span { display: block; margin-bottom: .25rem; }
.page-workshop .workshop-fields { margin: 0; }
.editor-entry { padding: .9rem 0; border-bottom: 1px solid #c9d1be; display: grid; gap: .65rem; }
.editor-entry h3 { margin: 0; font-size: 1rem; }
.editor-row-actions { display: flex; flex-wrap: wrap; gap: .45rem; }
.editor-page-image { display: block; max-width: min(100%, 290px); max-height: 170px; object-fit: contain; border-radius: .4rem; }
</style>
