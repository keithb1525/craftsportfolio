<template>
  <section class="adm-card workshop" :aria-label="mode === 'items' ? 'Showcase editor' : 'Page editor'">
    <p class="workshop-kicker">Site workshop</p>
    <h2>{{ mode === 'items' ? 'Showcase' : 'Page text' }}</h2>
    <p v-if="error" class="adm-error" role="alert">{{ error }}</p>
    <p v-if="notice" class="adm-notice" role="status">{{ notice }}</p>
    <p v-if="!content && !error" role="status">Loading…</p>
    <button v-if="!content && error" class="adm-btn" @click="load">Retry</button>

    <template v-if="content && mode === 'items'">
      <p>Add pieces as drafts. Only published pieces appear on the public site.</p>
      <div class="workshop-list">
        <button type="button" class="adm-btn" :disabled="busy" @click="edit()">Add an item</button>
        <button v-for="item in content.items" :key="item.slug" type="button" class="adm-btn workshop-outline"
          :disabled="busy" @click="edit(item)">{{ item.title }} · {{ item.published ? 'Published' : 'Draft' }}</button>
      </div>
      <form v-if="editing" class="adm-form" @submit.prevent="saveItem()">
        <fieldset :disabled="busy" class="workshop-fields">
          <legend>{{ editing.fresh ? 'New item' : 'Edit item' }}</legend>
          <label><span>Title</span><input v-model="editing.title" required maxlength="120" /></label>
          <label><span>Category</span><input v-model="editing.type" maxlength="80" /></label>
          <label><span>Description</span><textarea v-model="editing.description" rows="4" maxlength="1300"></textarea></label>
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

    <form v-if="content && mode === 'pages'" class="adm-form" @submit.prevent="savePage">
      <p>Update the public text, not the layout. Leave a field blank to use the template wording.</p>
      <label><span>Page</span><select v-model="page" :disabled="busy" @change="fillPage">
        <option v-for="name in Object.keys(pageFields)" :key="name" :value="name">{{ name[0].toUpperCase() + name.slice(1) }}</option>
      </select></label>
      <fieldset class="workshop-fields" :disabled="busy">
        <legend>Editable text</legend>
        <label v-for="([key, title, max]) in pageFields[page]" :key="key">
          <span>{{ title }}</span>
          <textarea v-if="max > 250" v-model="fields[key]" :maxlength="max" rows="4" :placeholder="templateValue(page,key)"></textarea>
          <input v-else v-model="fields[key]" :maxlength="max" :placeholder="templateValue(page,key)" />
        </label>
      </fieldset>
      <button class="adm-btn" :disabled="busy">{{ busy ? 'Saving…' : 'Save page text' }}</button>
    </form>
  </section>
</template>

<script setup>
import { onMounted, ref } from 'vue'
import { getContent, saveContent, getEditorPhoto } from './api.js'
import home from '../content/home.json'
import about from '../content/about.json'
import showcase from '../content/showcase.json'
import faq from '../content/faq.json'

defineProps({ mode: { type: String, required: true } })
const pageFields = {
  home: [['title','Title',120],['tagline','Tagline',250],['aboutHeading','About heading',120],['bio','About text',2400],['contactHeading','Contact heading',120],['contactSubtext','Contact introduction',400]],
  showcase: [['title','Title',120],['intro','Introduction',500]],
  about: [['title','Title',120],['intro','Introduction',500],['story','Story',3200]],
  faq: [['title','Title',120],['intro','Introduction',500]],
  contact: [['heading','Contact heading',120],['subtext','Introduction',500]],
}
const defaults = { home, about, showcase, faq, contact: { heading: 'Get in Touch', subtext: 'Interested in a piece or a commission? Send a message.' } }
const templateValue = (name, key) => String(defaults[name][key] ?? '').replace(/<[^>]+>/g, '')
const content = ref(null)
const editing = ref(null)
const page = ref('home')
const fields = ref({})
const photo = ref('')
const photoPreview = ref('')
const removePhoto = ref(false)
const fileKey = ref(0)
const busy = ref(false)
const confirmDelete = ref(false)
const error = ref('')
const notice = ref('')
let selection = 0

async function run(fn) {
  if (busy.value) return
  busy.value = true
  error.value = ''
  notice.value = ''
  try { await fn() } catch (err) { error.value = err.message || 'Try again.' }
  finally { busy.value = false }
}
function fillPage() { fields.value = { ...content.value.pages[page.value] }; notice.value = '' }
function load() { return run(async () => { content.value = await getContent(); fillPage() }) }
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
  editing.value = { title: '', type: '', description: '', price: '', availability: '', alt: '', ...item, fresh: !item }
  showPhoto(item)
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

function savePage() {
  return run(async () => {
    content.value = await saveContent({ revision: content.value.revision, kind: 'page', page: page.value, fields: fields.value })
    fillPage()
    notice.value = 'Page text saved.'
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
    if (removeItem) { clearPhotoSelection(); editing.value = null; confirmDelete.value = false }
    else edit(content.value.items.find(entry => entry.slug === slug))
    notice.value = removeItem ? 'Item removed.' : item.published ? 'Published to the showcase.' : 'Draft saved.'
  })
}
</script>
