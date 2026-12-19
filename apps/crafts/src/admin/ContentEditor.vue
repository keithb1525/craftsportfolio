<template>
  <section class="adm-card workshop" aria-label="Showcase editor">
    <p class="workshop-kicker">Site workshop</p>
    <h2>Showcase</h2>
    <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="adm-notice" role="status">{{ notice }}</p>
    <p v-if="!content && !error" role="status">Loading…</p>
    <button v-if="!content && error" class="adm-btn" @click="load">Retry</button>

    <template v-if="content">
      <ShowcaseCards v-show="!editing" ref="showcaseCards" :items="content.items" :busy="busy" @edit="openItem" />
      <form v-if="editing" class="adm-form" @submit.prevent="saveItem()">
        <div class="workshop-list">
          <button class="adm-btn workshop-outline" type="button" :disabled="busy" @click="closeItem">Back to items</button>
          <span v-if="itemDirty" class="adm-hint">Unsaved changes</span>
        </div>
        <fieldset ref="itemFields" :disabled="busy" class="workshop-fields" tabindex="-1">
          <legend>{{ editing.fresh ? 'New item' : 'Edit item' }}</legend>
          <label><span>Title</span><input v-model="editing.title" required maxlength="120" /></label>
          <label><span>Category</span><input v-model="editing.type" maxlength="80" /></label>
          <label><span>Description</span><textarea v-model="editing.description" rows="4" maxlength="1300"></textarea></label>
          <label><span>Medium</span><input v-model="editing.medium" maxlength="80" /></label>
          <label><span>Dimensions</span><input v-model="editing.dimensions" maxlength="80" /></label>
          <label><span>Price or price note</span><input v-model="editing.price" maxlength="40" /></label>
          <label><span>Availability</span><select v-model="editing.availability">
            <option value="">Not specified</option><option>Available</option><option>Sold</option><option>Commission Only</option>
          </select></label>
          <img v-if="photoPreview" class="workshop-preview" :src="photoPreview" :alt="editing.alt || 'Selected photo preview'" />
          <label><span>{{ editing.photoId ? 'Replace photo' : 'Add photo' }}</span><input :key="fileKey" type="file" accept="image/jpeg,image/png,image/webp" @change="selectPhoto" /></label>
          <p class="adm-hint">JPEG, PNG, or WebP. Large photos are resized automatically.</p>
          <label><span>Photo description for screen readers</span><input v-model="editing.alt" maxlength="160" :required="(!!editing.photoId || !!photo) && !removePhoto" /></label>
          <label v-if="editing.photoId" class="workshop-choice"><input v-model="removePhoto" type="checkbox" @change="clearPhotoSelection" /> Remove saved photo</label>
          <label class="workshop-choice"><input v-model="editing.published" type="checkbox" /> Publish on the public showcase</label>
        </fieldset>
        <div class="workshop-list">
          <button class="adm-btn" :disabled="busy">{{ busy ? 'Saving…' : 'Save item' }}</button>
          <button v-if="!editing.fresh" class="adm-btn workshop-outline" type="button" :disabled="busy" @click="confirmDelete = !confirmDelete">
            {{ confirmDelete ? 'Keep item' : 'Remove item' }}
          </button>
          <button v-if="confirmDelete" type="button" class="adm-btn" :disabled="busy" @click="saveItem(true)">Confirm removal</button>
        </div>
      </form>
    </template>

  </section>
</template>

<script setup>
import { computed, nextTick, onMounted, onUnmounted, ref, watch } from 'vue'
import { onBeforeRouteLeave } from 'vue-router'
import ShowcaseCards from './ShowcaseCards.vue'
import { getContent, saveContent, getEditorPhoto } from './api.js'

const content = ref(null)
const editing = ref(null)
const initialItem = ref('')
const showcaseCards = ref(null)
const itemFields = ref(null)
const photo = ref('')
const photoPreview = ref('')
const removePhoto = ref(false)
const fileKey = ref(0)
const busy = ref(false)
const confirmDelete = ref(false)
const error = ref('')
const notice = ref('')
let selection = 0

const itemSnapshot = item => JSON.stringify([
  item.title, item.type, item.description, item.medium, item.dimensions, item.price, item.availability, item.alt, !!item.published,
])
const itemDirty = computed(() => !!editing.value && (
  !!photo.value || removePhoto.value || itemSnapshot(editing.value) !== initialItem.value
))

function confirmItemLeave() {
  if (editing.value && busy.value) return false
  return !itemDirty.value || window.confirm('Discard unsaved changes to this item?')
}

function beforeUnload(event) {
  event.preventDefault()
  event.returnValue = ''
}

watch(itemDirty, dirty => {
  if (dirty) window.addEventListener('beforeunload', beforeUnload)
  else window.removeEventListener('beforeunload', beforeUnload)
})
onUnmounted(() => window.removeEventListener('beforeunload', beforeUnload))
onBeforeRouteLeave(confirmItemLeave)
defineExpose({ confirmItemLeave })

async function run(fn) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await fn() } catch (err) { error.value = err.message || 'Try again.' }
  finally { busy.value = false }
}
function load() { return run(async () => { content.value = await getContent() }) }
onMounted(load)
function clearPhotoSelection() {
  selection++
  fileKey.value++
  photo.value = ''
  photoPreview.value = ''
}
async function showPhoto(item) {
  if (!item?.photoId) return
  const token = selection
  try {
    const preview = await getEditorPhoto(item.photoId)
    if (token === selection) photoPreview.value = preview
  } catch { if (token === selection) error.value = 'Could not load the saved photo.' }
}
function edit(item) {
  clearPhotoSelection()
  removePhoto.value = false
  confirmDelete.value = false
  notice.value = ''
  error.value = ''
  editing.value = { title: '', type: '', description: '', medium: '', dimensions: '', price: '', availability: '', alt: '', published: false, ...item, fresh: !item }
  initialItem.value = itemSnapshot(editing.value)
  showPhoto(item)
}
async function openItem(item) {
  if (!confirmItemLeave()) return
  edit(item)
  await nextTick()
  itemFields.value?.focus()
}
async function showList(slug) {
  clearPhotoSelection()
  editing.value = null
  removePhoto.value = false
  confirmDelete.value = false
  await nextTick()
  showcaseCards.value?.focusList(slug)
}
function closeItem() {
  if (!confirmItemLeave()) return
  notice.value = ''
  error.value = ''
  return showList(editing.value?.slug)
}
async function selectPhoto(event) {
  const file = event.target.files?.[0]
  if (!file) return
  return run(async () => {
    if (!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size > 20 * 1024 * 1024) {
      throw new Error('Choose a JPEG, PNG, or WebP file under 20 MB.')
    }
    const bitmap = await createImageBitmap(file)
    try {
      const ratio = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
      const canvas = document.createElement('canvas')
      canvas.width = Math.max(1, Math.floor(bitmap.width * ratio))
      canvas.height = Math.max(1, Math.floor(bitmap.height * ratio))
      const ctx = canvas.getContext('2d')
      ctx.fillStyle = '#fff'
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
      let preview
      for (const quality of [0.83, 0.7, 0.55, 0.4]) {
        preview = canvas.toDataURL('image/jpeg', quality)
        if (preview.length < 1024 * 1024) break
      }
      if (!preview.startsWith('data:image/jpeg;base64,') || preview.length >= 1024 * 1024) throw new Error('Choose a smaller photo.')
      selection++
      photoPreview.value = preview
      photo.value = preview.split(',')[1]
      removePhoto.value = false
    } finally { bitmap.close() }
  })
}

function saveItem(removeItem = false) {
  return run(async () => {
    const item = editing.value
    const slug = item.slug || item.title.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').slice(0,65).replace(/^-+|-+$/g,'')
    if (!slug) throw new Error('Use at least one letter or number in the title.')
    content.value = await saveContent({
      revision: content.value.revision, kind: 'item', slug, newItem: item.fresh, fields: item,
      published: item.published, photo: photo.value || null, removePhoto: removePhoto.value, removeItem,
    })
    if (removeItem) await showList()
    else edit(content.value.items.find(entry => entry.slug === slug))
    notice.value = removeItem ? 'Item removed.' : item.published ? 'Published to the showcase.' : 'Draft saved.'
  })
}
</script>
