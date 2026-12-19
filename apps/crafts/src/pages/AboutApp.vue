<template>
  <main class="about-page">

    <section class="about-hero" :class="{ 'about-hero--photo': heroPhoto }">
      <img v-if="heroPhoto" :src="heroPhoto" :alt="text.photoAlt || ''" class="about-banner">
      <div class="about-hero-overlay">
        <h1>{{ name }}</h1>
        <p v-if="tagline" class="about-tagline">{{ tagline }}</p>
      </div>
    </section>

    <section class="about-story" :style="storyBgStyle">
      <div class="about-story-inner">
        <span class="section-label">{{ text.storyLabel || 'The Artist' }}</span>
        <h2>{{ text.storyHeading || 'My Story' }}</h2>
        <p style="white-space: pre-wrap">{{ text.story || story }}</p>
        <div v-if="stats.length" class="about-stats">
          <div class="stat" v-for="s in stats" :key="s.label">
            <span class="stat-value">{{ s.value }}</span>
            <span class="stat-label">{{ s.label }}</span>
          </div>
        </div>
      </div>
    </section>

    <section v-if="processSteps.length" class="about-process">
      <div class="process-header">
        <span class="section-label">{{ text.processLabel || 'Behind the Scenes' }}</span>
        <h2>{{ text.processHeading || 'The Process' }}</h2>
      </div>
      <div class="process-grid">
        <div v-for="(step, i) in processSteps" :key="i" class="process-card">
          <div class="process-card-body">
            <span class="process-step-num">0{{ i + 1 }}</span>
            <h3>{{ step.title }}</h3>
            <p>{{ step.description }}</p>
          </div>
        </div>
      </div>
    </section>

    <section v-if="materials.length" class="about-materials" :style="materialsBgStyle">
      <span class="section-label">{{ text.materialsLabel || 'What I Work With' }}</span>
      <h2>{{ text.materialsHeading || 'Materials & Mediums' }}</h2>
      <div class="materials-list">
        <span v-for="m in materials" :key="m" class="material-tag">{{ m }}</span>
      </div>
    </section>

    <ContactSection :heading="text.contactHeading || undefined" :subtext="text.contactSubtext || undefined" />

  </main>
</template>

<script setup>
import { computed } from 'vue'
import { pageText, pagePhoto } from '../api/content.js'
import about from '../content/about.json'
import ContactSection from '../components/ContactSection.vue'
import { tintedBg } from '../utils/images.js'

const text = pageText('about')
const name = computed(() => text.value.title ?? about.title ?? 'About the Maker')
const tagline = computed(() => text.value.intro ?? about.intro ?? '')
const story   = about.story ?? ''

const heroPhoto = pagePhoto('about')
const storyBgStyle = tintedBg(about.storyBg, 'rgba(240,248,255,0.92)')
const materialsBgStyle = tintedBg(about.materialsBg, 'rgba(14,116,144,0.88)')
const s = about.stats ?? {}
const stats = computed(() => [
  { value: text.value.yearsExperience || (s.yearsExperience != null ? s.yearsExperience + '+' : null), label: text.value.yearsLabel || 'Years Creating' },
  { value: text.value.piecesMade || (s.piecesMade != null ? s.piecesMade + '+' : null), label: text.value.piecesLabel || 'Pieces Made' },
  { value: text.value.materialsCount || (s.materialsCount != null ? s.materialsCount + '+' : null), label: text.value.materialsCountLabel || 'Materials Used' },
].filter(x => x.value !== null))
const materials = computed(() => text.value.materials ?? about.materials ?? [])
const processSteps = computed(() => text.value.processSteps ?? about.processSteps ?? [])
</script>

<style scoped>
.about-page .about-hero { background: var(--garden-sage, #e6ead8); height: auto; flex-direction: column; padding: clamp(1.5rem,4vw,3.5rem); }
.about-page .about-hero h1, .about-page .about-tagline { color: var(--garden-ink, #22392e); }
.about-banner { display: block; width: min(100%, 680px); height: clamp(8rem,24vw,14rem); object-fit: contain; margin: 0 auto 1rem; }
.about-page :is(.about-story,.process-card,.about-materials) { background: var(--garden-paper, #fffdf7); }
.about-page :is(.about-materials,.about-materials h2,.about-materials .section-label) { color: var(--garden-ink, #22392e); }

.about-page {
  font-family: 'Lato', sans-serif;
  background: #e0f2fe;
  min-height: 100vh;
  padding-bottom: 4rem;
}

.about-hero {
  height: 55vh;
  background-size: cover;
  background-position: center;
  display: flex;
  align-items: center;
  justify-content: center;
  text-align: center;
  padding: 2rem;
}
.about-hero-overlay h1 {
  font-family: 'Playfair Display', serif;
  font-size: clamp(2.2rem, 4vw, 4rem);
  font-weight: 400;
  color: #f0f8ff;
  margin-bottom: 1rem;
  animation: fadeUp 0.8s ease both;
}
.about-tagline {
  font-family: 'Playfair Display', serif;
  font-style: italic;
  font-size: 1.2rem;
  color: rgba(240,248,255,0.88);
  animation: fadeUp 0.8s 0.2s ease both;
}

.section-label {
  display: block;
  font-size: 0.75rem;
  letter-spacing: 3px;
  text-transform: uppercase;
  color: #2e86ab;
  font-weight: 600;
  margin-bottom: 0.5rem;
}

.about-story {
  background: #f0f8ff;
  margin: 2rem var(--app-margin);
  border-radius: 20px;
  padding: 3.5rem;
  border: 1px solid rgba(46,134,171,0.2);
  animation: fadeUp 0.7s 0.1s ease both;
}
.about-story-inner { max-width: 680px; }
.about-story h2 {
  font-family: 'Playfair Display', serif;
  font-size: 2rem;
  font-weight: 400;
  color: #0f2d4a;
  margin-bottom: 1.25rem;
}
.about-story p {
  font-size: 1.05rem;
  line-height: 1.95;
  color: #1e3a5f;
  margin-bottom: 2rem;
}
.about-stats {
  display: flex;
  gap: 2.5rem;
  padding-top: 1.5rem;
  border-top: 1px solid #bde0f0;
}
.stat { display: flex; flex-direction: column; }
.stat-value {
  font-family: 'Playfair Display', serif;
  font-size: 2rem;
  color: #2e86ab;
  line-height: 1;
}
.stat-label {
  font-size: 0.8rem;
  letter-spacing: 1px;
  text-transform: uppercase;
  color: #1a5276;
  margin-top: 0.25rem;
}

.about-process { margin: 0 var(--app-margin) 2rem; }
.process-header { text-align: center; padding: 3rem 0 2rem; }
.process-header h2 {
  font-family: 'Playfair Display', serif;
  font-size: 2rem;
  font-weight: 400;
  color: #0f2d4a;
  margin-bottom: 0.75rem;
}
.process-grid {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 1.5rem;
}
.process-card {
  background: #f0f8ff;
  border-radius: 16px;
  overflow: hidden;
  box-shadow: 0 2px 12px rgba(15,45,74,0.08);
  transition: transform 0.3s ease, box-shadow 0.3s ease;
  animation: cardFadeUp 0.6s ease both;
}
.process-card:nth-child(1) { animation-delay: 0.1s; }
.process-card:nth-child(2) { animation-delay: 0.2s; }
.process-card:nth-child(3) { animation-delay: 0.3s; }
.process-card:nth-child(4) { animation-delay: 0.4s; }
.process-card:hover {
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(15,45,74,0.14);
}
.process-image {
  height: 200px;
  background-size: cover;
  background-position: center;
  transition: transform 0.5s ease;
}
.process-card:hover .process-image { transform: scale(1.04); }
.process-card-body { padding: 1.5rem; }
.process-step-num {
  font-family: 'Playfair Display', serif;
  font-size: 2rem;
  color: #bde0f0;
  line-height: 1;
  display: block;
  margin-bottom: 0.5rem;
}
.process-card-body h3 {
  font-family: 'Playfair Display', serif;
  font-size: 1.15rem;
  font-weight: 400;
  color: #0f2d4a;
  margin-bottom: 0.5rem;
}
.process-card-body p { font-size: 0.9rem; color: #1e3a5f; line-height: 1.7; }

.about-materials {
  background: #0e7490;
  margin: 0 var(--app-margin);
  border-radius: 20px;
  padding: 3rem;
  text-align: center;
}
.about-materials .section-label { color: #bde0f0; }
.about-materials h2 {
  font-family: 'Playfair Display', serif;
  font-size: 1.8rem;
  font-weight: 400;
  color: #f0f8ff;
  margin-bottom: 1.5rem;
}
.materials-list { display: flex; flex-wrap: wrap; gap: 0.75rem; justify-content: center; }
.material-tag {
  background: rgba(240,248,255,0.15);
  color: #f0f8ff;
  border: 1px solid rgba(240,248,255,0.3);
  padding: 0.4rem 1rem;
  border-radius: 50px;
  font-size: 0.88rem;
  letter-spacing: 0.5px;
  transition: background 0.2s, transform 0.2s;
}
.material-tag:hover {
  background: rgba(240,248,255,0.25);
  transform: translateY(-2px);
}

@media (max-width: 768px) {
  .about-hero { height: auto; min-height: 40vh; }
  .about-story, .about-process, .about-materials { margin: 1rem; padding: 1.5rem; }
  .process-grid { grid-template-columns: 1fr; }
  .about-stats { gap: 1.5rem; }
}
</style>
