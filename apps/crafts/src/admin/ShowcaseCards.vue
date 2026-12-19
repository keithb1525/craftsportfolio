<template>
  <div class="showcase-library">
    <div class="library-heading">
      <p class="adm-hint">Only published pieces appear on the public showcase.</p>
      <button ref="addButton" class="adm-btn" type="button" :disabled="busy" @click="$emit('edit', null)">Add an item</button>
    </div>

    <div v-if="items.length" class="filters" role="group" aria-label="Find showcase items">
      <label class="search-field">
        <span>Search items</span>
        <input ref="searchField" v-model="query" type="search" placeholder="Try a title, category, or keyword" />
      </label>
      <label>
        <span>Publication</span>
        <select v-model="publication">
          <option value="">Any status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
      </label>
      <label>
        <span>Category</span>
        <select v-model="category">
          <option value="">All categories</option>
          <option v-for="option in categories" :key="option.key" :value="option.key">{{ option.label }}</option>
        </select>
      </label>
      <label>
        <span>Availability</span>
        <select v-model="availability">
          <option value="">Any availability</option>
          <option v-for="option in availabilities" :key="option.key" :value="option.key">{{ option.label }}</option>
        </select>
      </label>
      <label>
        <span>Sort by</span>
        <select v-model="sort">
          <option value="showcase">Showcase order</option>
          <option value="title-asc">Title A–Z</option>
          <option value="title-desc">Title Z–A</option>
          <option value="category">Category</option>
          <option value="draft-first">Drafts first</option>
        </select>
      </label>
    </div>

    <div class="list-info">
      <p role="status">{{ results.length }} of {{ items.length }} {{ items.length === 1 ? 'item' : 'items' }}</p>
      <button v-if="hasFilters" class="adm-btn workshop-outline" type="button" @click="resetFilters()">Clear filters</button>
    </div>

    <p v-if="!items.length" class="empty">No items yet. Use <strong>Add an item</strong> to create your first draft.</p>
    <p v-else-if="!results.length" class="empty">No items match. Try a different search or clear the filters.</p>
    <ul v-else class="item-grid" aria-label="Showcase items">
      <li v-for="item in results" :key="item.slug">
        <button
          class="item-card"
          type="button"
          :disabled="busy"
          :data-item-slug="item.slug"
          :aria-labelledby="`item-title-${item.slug}`"
          :aria-describedby="`item-state-${item.slug} item-details-${item.slug}`"
          @click="$emit('edit', item)"
        >
          <span class="card-top">
            <span :id="`item-state-${item.slug}`" class="publication" :class="{ published: item.published }">{{ item.published ? 'Published' : 'Draft' }}</span>
            <span class="open-hint" aria-hidden="true">Edit <span>›</span></span>
          </span>
          <span :id="`item-title-${item.slug}`" class="card-title"><span class="sr-only">Edit </span>{{ item.title }}</span>
          <span :id="`item-details-${item.slug}`" class="card-details">
            <span>{{ item.type || 'Uncategorized' }}</span>
            <span>{{ item.availability || 'Availability not set' }}</span>
            <span v-if="item.price" class="card-price">{{ item.price }}</span>
          </span>
        </button>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'

const props = defineProps({
  items: { type: Array, default: () => [] },
  busy: Boolean,
})
defineEmits(['edit'])

const query = ref('')
const publication = ref('')
const category = ref('')
const availability = ref('')
const sort = ref('showcase')
const searchField = ref(null)
const addButton = ref(null)
const collator = new Intl.Collator('en', { sensitivity: 'base', numeric: true })

const fold = value => String(value ?? '').normalize('NFD').replace(/\p{Mark}+/gu, '').toLowerCase().trim()
const keyFor = value => fold(value) ? `value:${fold(value)}` : 'missing'
const titleOrder = (a, b) => collator.compare(a.title, b.title)
function optionsFor(field, missingLabel) {
  const options = new Map()
  for (const item of props.items) {
    const key = keyFor(item[field])
    if (!options.has(key)) options.set(key, { key, label: String(item[field] ?? '').trim() || missingLabel })
  }
  return [...options.values()].sort((a, b) => collator.compare(a.label, b.label))
}

const categories = computed(() => optionsFor('type', 'Uncategorized'))
const availabilities = computed(() => optionsFor('availability', 'Not set'))
const hasFilters = computed(() => !!(query.value.trim() || publication.value || category.value || availability.value))

// A save may change the last item in a category. Don't leave a select pointing
// to an option that no longer exists in the saved inventory.
watch(categories, options => { if (!options.some(option => option.key === category.value)) category.value = '' })
watch(availabilities, options => { if (!options.some(option => option.key === availability.value)) availability.value = '' })

const results = computed(() => {
  const words = fold(query.value).split(/\s+/).filter(Boolean)
  const visible = props.items.filter(item => {
    if (publication.value && (item.published ? 'published' : 'draft') !== publication.value) return false
    if (category.value && keyFor(item.type) !== category.value) return false
    if (availability.value && keyFor(item.availability) !== availability.value) return false
    const searchable = fold([item.title, item.type, item.description, item.medium, item.dimensions, item.price, item.availability].join(' '))
    return words.every(word => searchable.includes(word))
  })
  switch (sort.value) {
    case 'title-asc': return visible.sort(titleOrder)
    case 'title-desc': return visible.sort((a, b) => titleOrder(b, a))
    case 'category':
      return visible.sort((a, b) =>
        collator.compare(a.type || 'Uncategorized', b.type || 'Uncategorized') || titleOrder(a, b))
    case 'draft-first': return visible.sort((a, b) => Number(!!a.published) - Number(!!b.published))
    default: return visible
  }
})

async function resetFilters() {
  query.value = publication.value = category.value = availability.value = ''
  await nextTick()
  searchField.value?.focus()
}

function focusList(slug) {
  const root = searchField.value?.closest('.showcase-library')
  const card = Array.from(root?.querySelectorAll('[data-item-slug]') ?? [])
    .find(node => node.dataset.itemSlug === slug)
  const destination = card ?? searchField.value ?? addButton.value
  destination?.focus()
}

defineExpose({ focusList })
</script>

<style scoped>
.showcase-library { min-width: 0; }
.library-heading, .list-info, .card-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: .65rem;
}
.library-heading { margin-bottom: 1rem; }
.library-heading p, .list-info p { margin: 0; }
.filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 10rem), 1fr));
  gap: .55rem .85rem;
  margin-bottom: .9rem;
}
.filters label { margin: 0; color: #30372b; }
.filters label > span { margin-bottom: .25rem; }
.search-field { grid-column: 1 / -1; }
.list-info { margin: .2rem 0 .8rem; font-size: .9rem; }
.list-info button { padding-block: .35rem; }
.item-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 14rem), 1fr));
  gap: .7rem;
  list-style: none;
  margin: 0;
  padding: 0;
}
.item-grid li { min-width: 0; }
.item-card {
  display: grid;
  grid-template-rows: auto auto 1fr;
  align-content: start;
  gap: .4rem;
  width: 100%;
  height: 100%;
  padding: .8rem .9rem;
  color: #30372b;
  background: #fffdf8;
  border: 1px solid #cdbfa8;
  border-radius: .75rem;
  text-align: left;
  letter-spacing: normal;
  overflow-wrap: anywhere;
}
.item-card:hover {
  background: #f4f2e8;
  border-color: #7d8a6b;
  transform: none;
}
.item-card:disabled { opacity: .65; cursor: not-allowed; }
.card-title { font-size: 1rem; line-height: 1.3; }
.card-details {
  display: flex;
  flex-wrap: wrap;
  align-content: start;
  column-gap: .65rem;
  row-gap: .1rem;
  font-size: .8rem;
  font-weight: 400;
  color: #4f5949;
}
.card-price { flex-basis: 100%; }
.publication {
  display: inline-block;
  border-radius: 2rem;
  padding: .1rem .52rem;
  color: #694218;
  background: #f7ead6;
  font-size: .75rem;
}
.publication.published { color: #28452f; background: #e5eddf; }
.open-hint { color: #45583f; font-size: .82rem; }
.open-hint span { margin-left: .15rem; font-size: 1rem; }
@media (min-width: 360px) and (max-width: 520px) {
  .filters { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .filters select { min-width: 0; padding-inline: .5rem; font-size: .9rem; }
}
.empty {
  border: 1px dashed #cdbfa8;
  color: #4f5949;
  padding: 1rem;
  border-radius: .75rem;
  margin: 0;
}
</style>
