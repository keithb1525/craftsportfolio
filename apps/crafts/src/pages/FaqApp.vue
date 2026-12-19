<template>
  <main class="faq-page">

    <section class="faq-hero" :class="{ 'faq-hero--photo': heroPhoto }">
      <img v-if="heroPhoto" :src="heroPhoto" :alt="text.photoAlt || ''" class="faq-banner">
      <h1>{{ title }}</h1>
      <p>{{ intro }}</p>
    </section>

    <section class="faq-list" aria-label="Questions">
      <p v-if="!faqs.length">{{ text.emptyText || 'Have a question? Get in touch below.' }}</p>
      <div
        v-for="(item, i) in faqs"
        :key="i"
        class="faq-item"
        :class="{ 'faq-item--open': openIndex === i }"
      >
        <button
          :id="`faq-q-${i}`"
          class="faq-question"
          type="button"
          :aria-expanded="openIndex === i"
          :aria-controls="`faq-a-${i}`"
          @click="toggle(i)"
        >
          <span>{{ item.question }}</span>
          <span class="faq-icon" aria-hidden="true">{{ openIndex === i ? '−' : '+' }}</span>
        </button>
        <div :id="`faq-a-${i}`" class="faq-answer" role="region" :aria-labelledby="`faq-q-${i}`">
          <p>{{ item.answer }}</p>
        </div>
      </div>
    </section>

    <section class="faq-cta">
      <p>{{ text.ctaHeading || 'Still have questions?' }}</p>
      <RouterLink to="/contact" class="cta-btn">{{ text.ctaButton || 'Get in Touch' }}</RouterLink>
    </section>

    <ContactSection :heading="text.contactHeading || undefined" :subtext="text.contactSubtext || undefined" />

  </main>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { pageText, pagePhoto } from '../api/content.js'
import faq from '../content/faq.json'
import ContactSection from '../components/ContactSection.vue'

const text = pageText('faq')
const title = computed(() => text.value.title ?? faq.title ?? 'Frequently Asked Questions')
const intro = computed(() => text.value.intro || faq.intro || 'Common questions about custom crafts.')
const faqs = computed(() => Array.isArray(text.value.items) ? text.value.items : faq.items ?? [])
const heroPhoto = pagePhoto('faq')

const openIndex = ref(null)
watch(faqs, () => { openIndex.value = null })
const toggle = i => { openIndex.value = openIndex.value === i ? null : i }
</script>

<style scoped>
.faq-banner { display: block; width: min(100%, 680px); height: clamp(8rem,24vw,14rem); object-fit: contain; margin: 0 auto 1rem; }
.faq-answer p { white-space: pre-wrap; overflow-wrap: anywhere; }
.faq-question span:first-child { overflow-wrap: anywhere; min-width: 0; }

.faq-page {
  font-family: 'Lato', sans-serif;
  background: #e0f2fe;
  min-height: 100vh;
  padding-bottom: 4rem;
}

.faq-hero {
  text-align: center;
  padding: 4rem 2rem 3rem;
  background: linear-gradient(rgba(15,45,74,0.7), rgba(15,45,74,0.7)) #0f2d4a;
  color: #f0f8ff;
}
.faq-hero h1 {
  font-family: 'Playfair Display', serif;
  font-size: clamp(2rem, 4vw, 3rem);
  font-weight: 400;
  color: inherit;
  margin-bottom: 0.75rem;
  animation: fadeUp 0.8s ease both;
}
.faq-hero p {
  font-style: italic;
  opacity: 0.88;
  font-size: 1.05rem;
  animation: fadeUp 0.8s 0.2s ease both;
}

.faq-list {
  margin: 2.5rem var(--app-margin);
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
}

.faq-item {
  background: #f0f8ff;
  border-radius: 12px;
  border: 1.5px solid #bde0f0;
  cursor: pointer;
  transition: border-color 0.25s, box-shadow 0.25s, transform 0.2s;
  animation: cardFadeUp 0.5s ease both;
}
.faq-item:nth-child(1) { animation-delay: 0.05s; }
.faq-item:nth-child(2) { animation-delay: 0.12s; }
.faq-item:nth-child(3) { animation-delay: 0.19s; }
.faq-item:nth-child(4) { animation-delay: 0.26s; }
.faq-item:nth-child(n+5) { animation-delay: 0.33s; }
.faq-item:hover { border-color: #2e86ab; transform: translateX(4px); }
.faq-item--open {
  border-color: #2e86ab;
  box-shadow: 0 4px 16px rgba(46,134,171,0.12);
  transform: translateX(4px);
}

.faq-question {
  width: 100%; text-align: left; background: transparent; letter-spacing: normal;
  display: flex;
  justify-content: space-between;
  align-items: center;
  padding: 1.25rem 1.5rem;
  font-size: 1rem;
  font-weight: 600;
  color: #0f2d4a;
  user-select: none;
  border-radius: 12px;
}
.faq-question:hover { background: transparent; transform: none; }
.faq-icon {
  font-size: 1.4rem;
  color: #2e86ab;
  line-height: 1;
  flex-shrink: 0;
  margin-left: 1rem;
  transition: transform 0.3s ease;
}


.faq-answer {
  max-height: 0;
  overflow: hidden;
  transition: max-height 0.3s ease, padding 0.3s ease, visibility 0.3s;
  padding: 0 1.5rem;
  visibility: hidden;
}
.faq-item--open .faq-answer {
  max-height: none;
  padding: 0 1.5rem 1.25rem;
  visibility: visible;
}
.faq-answer p {
  font-size: 0.95rem;
  line-height: 1.8;
  color: #1e3a5f;
  margin: 0;
  border-top: 1px solid #bde0f0;
  padding-top: 1rem;
}

.faq-cta {
  text-align: center;
  margin: 2rem var(--app-margin) 0;
  padding: 3rem;
  background: linear-gradient(rgba(30,58,95,0.88), rgba(15,45,74,0.92)) #1e3a5f;
  border-radius: 20px;
  color: #f0f8ff;
}
.faq-cta p {
  font-family: 'Playfair Display', serif;
  font-size: 1.4rem;
  font-style: italic;
  margin-bottom: 1.5rem;
}
.cta-btn {
  display: inline-block;
  background: #2e86ab;
  color: #f0f8ff;
  padding: 0.8rem 2.2rem;
  border-radius: 50px;
  text-decoration: none;
  font-size: 0.9rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  font-weight: 600;
  transition: background 0.2s, transform 0.2s;
}
.cta-btn:hover { background: #0e7490; color: #f0f8ff; text-decoration: none; transform: translateY(-2px); }

@media (max-width: 1200px) {
  .faq-hero { padding: 3rem 2rem; }
  .faq-list, .faq-cta { margin-left: var(--app-margin); margin-right: var(--app-margin); }
}
@media (max-width: 768px) {
  .faq-hero { padding: 2.5rem 1.5rem; }
  .faq-list, .faq-cta { margin: 1.5rem 1rem; }
}
</style>
