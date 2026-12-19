<template>
  <main class="showcase">
    <div class="garden-wrap mini-showcase">
      <header class="mini-showcase-head">
        <p class="garden-kicker">{{ text.kicker || 'Pillow of Faith Crafts' }}</p>
        <h1>{{ title }}</h1>
        <p class="mini-intro">{{ intro }}</p>
      </header>

      <template v-if="craftItems.length">
        <section class="shelf-controls" aria-label="Find showcase pieces">
          <div class="shelf-fields">
            <label class="shelf-field shelf-search" for="showcase-search">
              <span>Search</span>
              <span class="shelf-search-input">
                <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.65">
                  <circle cx="10.5" cy="10.5" r="5.5" /><path stroke-linecap="round" d="m15 15 4.25 4.25" />
                </svg>
                <input id="showcase-search" ref="searchInput" v-model="search" type="search" placeholder="Try ‘tumbler’ or ‘blue’"
                  maxlength="120" autocomplete="off" aria-controls="showcase-results">
              </span>
            </label>
            <label class="shelf-field" for="showcase-category">
              <span>Category</span>
              <select id="showcase-category" v-model="category" aria-controls="showcase-results">
                <option value="">All categories</option>
                <option v-for="option in filters.categories" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
            <label class="shelf-field" for="showcase-status">
              <span>Availability</span>
              <select id="showcase-status" v-model="status" aria-controls="showcase-results">
                <option value="">Any availability</option>
                <option v-for="option in filters.availabilities" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
            </label>
            <label class="shelf-field shelf-order" for="showcase-order">
              <span>Sort by</span>
              <select id="showcase-order" v-model="order" aria-controls="showcase-results">
                <option value="default">Default</option>
                <option value="name-asc">Name A–Z</option>
                <option value="name-desc">Name Z–A</option>
              </select>
            </label>
          </div>
          <div class="shelf-summary">
            <span role="status">{{ resultCount }}</span>
            <button v-if="hasChanges" type="button" class="shelf-clear" @click="clearControls">Clear all</button>
          </div>
        </section>
      </template>

      <div id="showcase-results">
        <ul v-if="results.length" class="mini-shelf" aria-label="Showcase items" role="list">
          <li v-for="item in results" :key="item.slug" class="mini-tile">
            <RouterLink :to="{ name: 'item', params: { slug: item.slug } }" class="mini-card">
              <div class="mini-photo">
                <img v-if="item.image && !missing.has(item.image)" :src="item.image" :alt="item.alt || ''"
                  loading="lazy" decoding="async" width="240" height="180" @error="missing.add(item.image)">
                <span v-else class="mini-no-photo">No photo available</span>
              </div>
              <div class="mini-detail">
                <p v-if="item.type" class="mini-type">{{ item.type }}</p>
                <h2 class="mini-title">{{ item.title }}</h2>
                <span class="mini-arrow" aria-hidden="true">→</span>
              </div>
            </RouterLink>
          </li>
        </ul>
        <div v-else-if="craftItems.length" class="mini-empty shelf-no-results">
          <h2>No matching pieces</h2>
          <p>Try a shorter search, or choose a different category or availability.</p>
        </div>
        <p v-else class="mini-empty">{{ text.emptyText || 'New pieces are coming soon.' }} <a href="#contact">tell us what you have in mind</a>.</p>
      </div>
    </div>

    <ContactSection :heading="text.contactHeading || undefined" :subtext="text.contactSubtext || undefined" />
  </main>
</template>

<script setup>
import { computed, nextTick, reactive, ref, watch } from 'vue'
import showcase from '../content/showcase.json'
import { craftItems, pageText } from '../api/content.js'
import ContactSection from '../components/ContactSection.vue'
import { showcaseOptions, showcaseResults } from '../showcase/catalog.js'

const text = pageText('showcase')
const title = computed(() => text.value.title || showcase.title || 'Our Collection')
const intro = computed(() => text.value.intro || showcase.intro || 'Explore the showcase and ask about any piece that catches your eye.')
const missing = reactive(new Set())
const search = ref('')
const searchInput = ref(null)
const category = ref('')
const status = ref('')
const order = ref('default')
const filters = computed(() => showcaseOptions(craftItems.value))
const results = computed(() => showcaseResults(craftItems.value, {
  search: search.value, category: category.value, status: status.value, order: order.value,
}))
const hasChanges = computed(() => search.value !== '' || category.value !== '' ||
  status.value !== '' || order.value !== 'default')
const resultCount = computed(() => results.value.length === craftItems.value.length
  ? `${results.value.length} ${results.value.length === 1 ? 'piece' : 'pieces'}`
  : `${results.value.length} of ${craftItems.value.length} pieces`)

watch(filters, options => {
  // Initial fallback content can be replaced when the published catalog loads.
  if (category.value && !options.categories.some(option => option.value === category.value)) category.value = ''
  if (status.value && !options.availabilities.some(option => option.value === status.value)) status.value = ''
})

async function clearControls() {
  search.value = ''
  category.value = ''
  status.value = ''
  order.value = 'default'
  await nextTick()
  searchInput.value?.focus()
}
</script>

<style scoped>
.mini-showcase { padding-block: clamp(1.3rem, 4vw, 3.65rem) clamp(.8rem, 2vw, 1.65rem); }
.mini-showcase-head { max-width: 52rem; margin-bottom: clamp(1rem, 2.7vw, 2rem); }
.mini-showcase-head h1 {
  margin: .3rem 0 .45rem; font: 600 clamp(2rem, 4.2vw, 3.75rem)/1.12 var(--garden-serif, Georgia, serif);
  letter-spacing: -.045em; color: var(--garden-dark, #19372a); overflow-wrap: anywhere;
}
.mini-intro { margin: 0; color: var(--garden-muted, #4d5e4c); overflow-wrap: anywhere; }
.shelf-controls {
  margin: 0 0 1rem; padding: .72rem .82rem .25rem;
  border: 1px solid var(--garden-line, #c9d1be); border-radius: .5rem;
  background: var(--garden-paper, #fffdf7);
}
.shelf-fields {
  display: grid; grid-template-columns: minmax(12rem, 1.55fr) repeat(3, minmax(0, 1fr));
  align-items: end; gap: .7rem;
}
.shelf-field { display: block; min-width: 0; margin: 0; color: var(--garden-dark, #19372a); font-size: .77rem; }
.shelf-field > span:first-child { display: block; margin-bottom: .23rem; line-height: 1.35; font-weight: 700; }
.shelf-field select, .shelf-field input[type="search"] {
  width: 100%; min-width: 0; min-height: 2.75rem; margin: 0; border-radius: .32rem;
  background: var(--garden-paper, #fffdf7); color: var(--garden-dark, #19372a);
  border: 1px solid var(--garden-line, #c9d1be); font-family: inherit; font-size: 1rem; line-height: 1.3;
}
.shelf-field select { padding: .42rem 1.3rem .42rem .55rem; text-overflow: ellipsis; }
.shelf-search-input { display: block; position: relative; }
.shelf-search-input svg {
  position: absolute; top: 50%; left: .58rem; transform: translateY(-50%); color: var(--garden-muted, #4d5e4c);
  pointer-events: none;
}
.shelf-field input[type="search"] { padding: .42rem .62rem .42rem 2rem; }
.shelf-field input[type="search"]::placeholder { color: var(--garden-muted, #4d5e4c); opacity: 1; }
.shelf-summary {
  display: flex; align-items: center; justify-content: space-between; gap: .5rem; min-height: 2.75rem;
  font-size: .8rem; color: var(--garden-muted, #4d5e4c);
}
.shelf-clear, .shelf-clear:hover {
  min-height: 2.75rem; margin-right: -.38rem; padding: .3rem .38rem;
  color: var(--garden-green, #284638); background: transparent; transform: none;
  font-family: inherit; font-size: .8rem; font-weight: 700; letter-spacing: normal; text-decoration: underline; text-underline-offset: .17em;
}
.shelf-clear:focus-visible,
.shelf-field input[type="search"]:focus-visible, .shelf-field select:focus-visible {
  outline: 2px solid var(--garden-green, #284638); outline-offset: 2px;
}
.shelf-no-results h2 { margin: 0 0 .25rem; font: 600 1.26rem/1.2 var(--garden-serif, Georgia, serif); }
.shelf-no-results p { margin: 0; }
.mini-shelf {
  list-style: none; margin: 0; padding: 0; display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr)); gap: .95rem;
}
.mini-tile { min-width: 0; }
.mini-card {
  display: grid; grid-template-rows: auto 1fr; height: 100%; min-width: 0;
  background: var(--garden-paper, #fffdf7); color: var(--garden-dark, #19372a);
  border: 1px solid var(--garden-line, #c9d1be); border-radius: .5rem;
}
.mini-card:hover { border-color: var(--garden-green, #284638); color: var(--garden-dark, #19372a); text-decoration: none; }
.mini-card:hover .mini-title { text-decoration: underline; text-underline-offset: .18em; }
.mini-photo {
  display: grid; place-items: center; block-size: clamp(7.5rem, 13vw, 10.5rem); min-width: 0;
  padding: .42rem; border-radius: .44rem .44rem 0 0; background: #edf0e4;
}
.mini-photo img { display: block; width: 100%; height: 100%; min-height: 0; min-width: 0; object-fit: scale-down; }
.mini-no-photo { color: var(--garden-muted, #4d5e4c); font-size: .77rem; text-align: center; }
.mini-detail {
  position: relative; display: flex; flex-direction: column; justify-content: center;
  padding: .63rem 2rem .7rem .66rem; min-height: 3.8rem; overflow-wrap: anywhere;
}
.mini-type { margin: 0 0 .17rem; color: var(--garden-muted, #4d5e4c); font-size: .66rem; line-height: 1.25; font-weight: 700; letter-spacing: .075em; text-transform: uppercase; }
.mini-title { margin: 0; color: inherit; font: 600 clamp(.96rem, 1.55vw, 1.21rem)/1.2 var(--garden-serif, Georgia, serif); }
.mini-arrow { position: absolute; top: 50%; right: .58rem; transform: translateY(-50%); font-size: .95rem; }
.mini-empty { border: 1px dashed var(--garden-line, #c9d1be); border-radius: .4rem; color: var(--garden-muted, #4d5e4c); padding: 1rem; }
.mini-empty a { color: var(--garden-green, #284638); text-decoration: underline; }
@media (min-width: 1220px) { .mini-shelf { grid-template-columns: repeat(5, minmax(0, 1fr)); } }
@media (max-width: 790px) { .mini-shelf { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: .72rem; } }
@media (max-width: 690px) {
  .shelf-controls { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .55rem; padding-bottom: .64rem; }
  .shelf-fields { display: contents; }
  .shelf-search { grid-column: 1 / -1; }
  .shelf-summary { align-self: end; font-size: .75rem; gap: .2rem; flex-wrap: wrap; }
}
@media (max-width: 560px) {
  .shelf-controls { padding-inline: .58rem; }
  .mini-shelf { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; }
  .mini-photo { block-size: clamp(6.5rem, 32vw, 8.7rem); }
}
</style>
