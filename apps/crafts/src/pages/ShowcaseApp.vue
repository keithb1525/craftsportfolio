<template>
  <main class="showcase">
    <div class="garden-wrap mini-showcase">
      <header class="mini-showcase-head">
        <p class="garden-kicker">Pillow of Faith Crafts</p>
        <h1>{{ title }}</h1>
        <p class="mini-intro">{{ intro }}</p>
      </header>

      <ul v-if="craftItems.length" class="mini-shelf" aria-label="Showcase items" role="list">
        <li v-for="item in craftItems" :key="item.slug" class="mini-tile">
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
      <p v-else class="mini-empty">New pieces are coming soon. In the meantime, <a href="#contact">tell us what you have in mind</a>.</p>
    </div>

    <ContactSection />
  </main>
</template>

<script setup>
import { computed, reactive } from 'vue'
import showcase from '../content/showcase.json'
import { craftItems, pageText } from '../api/content.js'
import ContactSection from '../components/ContactSection.vue'

const text = pageText('showcase')
const title = computed(() => text.value.title || showcase.title || 'Our Collection')
const intro = computed(() => text.value.intro || showcase.intro || 'Explore the showcase and ask about any piece that catches your eye.')
const missing = reactive(new Set())
</script>

<style scoped>
.mini-showcase { padding-block: clamp(1.3rem, 4vw, 3.65rem) clamp(.8rem, 2vw, 1.65rem); }
.mini-showcase-head { max-width: 52rem; margin-bottom: clamp(1rem, 2.7vw, 2rem); }
.mini-showcase-head h1 {
  margin: .3rem 0 .45rem; font: 600 clamp(2rem, 4.2vw, 3.75rem)/1.12 var(--garden-serif, Georgia, serif);
  letter-spacing: -.045em; color: var(--garden-dark, #19372a); overflow-wrap: anywhere;
}
.mini-intro { margin: 0; color: var(--garden-muted, #4d5e4c); overflow-wrap: anywhere; }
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
@media (max-width: 560px) {
  .mini-shelf { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: .6rem; }
  .mini-photo { block-size: clamp(6.5rem, 32vw, 8.7rem); }
}
</style>
