<template>
  <main class="welcome">

    <!-- Hero Collage -->
    <section class="hero">
      <div class="collage" aria-hidden="true">
        <div class="collage-item large" :style="{ backgroundImage: `url(${images[0]})` }"></div>
        <div class="collage-col">
          <div class="collage-item" :style="{ backgroundImage: `url(${images[1]})` }"></div>
          <div class="collage-item" :style="{ backgroundImage: `url(${images[2]})` }"></div>
        </div>
        <div class="collage-col">
          <div class="collage-item" :style="{ backgroundImage: `url(${images[3]})` }"></div>
          <div class="collage-item" :style="{ backgroundImage: `url(${images[4]})` }"></div>
        </div>
      </div>
      <div class="hero-overlay">
        <h1>{{ title }}</h1>
        <p class="tagline">{{ tagline }}</p>
        <div class="craft-hero-actions"><RouterLink to="/showcase" class="cta-btn">View the showcase</RouterLink><a href="#contact" class="cta-btn craft-secondary">Ask about custom work</a></div>
      </div>
    </section>

    <!-- About / Description -->
    <section class="about" :style="aboutBgStyle">
      <div class="about-inner">
        <h2>{{ aboutHeading }}</h2>
        <!-- bio is authored in the repo's content JSON (trusted), not user input -->
        <p v-if="text.bio" style="white-space: pre-wrap">{{ text.bio }}</p>
        <p v-else v-html="bio"></p>
      </div>
    </section>

    <!-- Social Media -->
    <section v-if="socials.length" class="social" :style="socialBgStyle">
      <h2>{{ socialHeading }}</h2>
      <div class="social-links">
        <a v-for="s in socials" :key="s.label" :href="s.url" target="_blank" rel="noopener noreferrer" class="social-card">
          <span class="social-icon" aria-hidden="true">{{ s.icon }}</span>
          <span>{{ s.label }}</span>
        </a>
      </div>
    </section>

    <!-- Contact -->
    <ContactSection :heading="contactHeading" :subtext="contactSubtext" />

  </main>
</template>

<script setup>
import { computed } from 'vue'
import { pageText } from '../api/content.js'
import home from '../content/home.json'
import ContactSection from '../components/ContactSection.vue'
import { PLACEHOLDERS, tintedBg } from '../utils/images.js'

const text = pageText('home')
const title = computed(() => text.value.title ?? home.title ?? 'Pillow of Faith Crafts')
const tagline = computed(() => text.value.tagline ?? home.tagline ?? 'Handmade and custom crafts')
const bio     = home.bio ?? ''

const images = [...(home.heroImages ?? [])]
while (images.length < 5) images.push(PLACEHOLDERS.collage)
images.length = 5

const socials = [
  { label: 'Instagram', icon: '📸', url: home.socials?.instagram },
  { label: 'Facebook',  icon: '📘', url: home.socials?.facebook },
  { label: 'Pinterest', icon: '📌', url: home.socials?.pinterest },
].filter(s => s.url)

const aboutHeading = computed(() => text.value.aboutHeading ?? home.aboutHeading ?? 'About the Maker')
const socialHeading  = home.socialHeading  ?? 'Follow the Work'
const contactHeading = computed(() => text.value.contactHeading ?? home.contactHeading ?? 'Custom inquiries')
const contactSubtext = computed(() => text.value.contactSubtext ?? home.contactSubtext ?? 'Interested in a piece? Reach out directly.')

const aboutBgStyle  = tintedBg(home.aboutBg,  'rgba(224,242,254,0.95)')
const socialBgStyle = tintedBg(home.socialBg, 'rgba(14,116,144,0.85)')
</script>

<style scoped>
/*
  Blue & Teal palette
  --navy:   #0f2d4a  deep navy
  --ocean:  #1a5276  mid blue
  --teal:   #0e7490  teal
  --steel:  #2e86ab  steel blue (accents)
  --sky:    #e0f2fe  pale sky
  --mist:   #f0f8ff  near-white blue
  --slate:  #1e3a5f  dark slate
  --ink:    #0a1f33  darkest
*/

.welcome {
  font-family: 'Lato', sans-serif;
  font-weight: 300;
  color: #0a1f33;
  background: #e0f2fe;
}

/* Hero */
.hero {
  position: relative;
  height: 55vh;
  overflow: hidden;
  margin: 1.5rem var(--app-margin) 0;
  border-radius: 24px;
}
.collage {
  display: grid;
  grid-template-columns: 2fr 1fr 1fr;
  height: 100%;
  gap: 6px;
}
.collage-item {
  background-size: cover;
  background-position: center;
  height: 100%;
  border-radius: 12px;
  overflow: hidden;
  transform-origin: center;
}
.collage-item.large {
  border-radius: 16px;
  animation: kenBurns1 20s ease-in-out infinite alternate;
}
.collage-col .collage-item:nth-child(1) { animation: kenBurns2 24s ease-in-out infinite alternate; }
.collage-col .collage-item:nth-child(2) { animation: kenBurns3 22s ease-in-out infinite alternate; }
.collage-col:last-child .collage-item:nth-child(1) { animation: kenBurns4 26s ease-in-out infinite alternate; }
.collage-col:last-child .collage-item:nth-child(2) { animation: kenBurns5 23s ease-in-out infinite alternate; }
.collage-col {
  display: flex;
  flex-direction: column;
  gap: 6px;
}
.collage-col .collage-item { flex: 1; }

.hero-overlay {
  position: absolute;
  inset: 0;
  background: linear-gradient(to bottom, rgba(15,45,74,0.25) 0%, rgba(15,45,74,0.7) 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  color: #f0f8ff;
  text-align: center;
  padding: 2rem;
  border-radius: 24px;
}
.hero-overlay h1 {
  font-family: 'Playfair Display', serif;
  font-size: clamp(2.2rem, 5vw, 4.5rem);
  font-weight: 400;
  color: inherit;
  margin-bottom: 0.75rem;
  text-shadow: 0 2px 12px rgba(15,45,74,0.5);
  letter-spacing: 1px;
  animation: fadeUp 0.8s ease both;
}
.tagline {
  font-family: 'Playfair Display', serif;
  font-style: italic;
  font-size: 1.15rem;
  opacity: 0.92;
  margin-bottom: 2.5rem;
  animation: fadeUp 0.8s 0.2s ease both;
}
.cta-btn {
  background: #2e86ab;
  color: #f0f8ff;
  padding: 0.8rem 2.2rem;
  text-decoration: none;
  font-family: 'Lato', sans-serif;
  font-size: 0.9rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  border-radius: 50px;
  transition: background 0.25s, transform 0.2s;
  box-shadow: 0 4px 16px rgba(14,116,144,0.35);
  animation: fadeUp 0.8s 0.4s ease both, pulse 3s 1.2s ease-in-out infinite;
}
.cta-btn:hover {
  background: #0e7490;
  color: #f0f8ff;
  text-decoration: none;
  transform: translateY(-2px);
  animation: none;
}

/* About */
.about {
  background: #f0f8ff;
  padding: 4rem 3rem;
  margin: 2rem var(--app-margin);
  border-radius: 20px;
  text-align: center;
  border: 1px solid rgba(46,134,171,0.25);
  animation: fadeUp 0.7s 0.1s ease both;
}
.about::before {
  content: '✦';
  display: block;
  color: #2e86ab;
  font-size: 1.5rem;
  margin-bottom: 1.5rem;
  animation: ornamentPulse 3s ease-in-out infinite;
}
.about-inner { max-width: 680px; margin: 0 auto; }
.about h2 {
  font-family: 'Playfair Display', serif;
  font-size: 2.2rem;
  font-weight: 400;
  color: #1a5276;
  margin-bottom: 1.5rem;
}
.about p {
  font-size: 1.05rem;
  line-height: 2;
  color: #0f2d4a;
}
.about p :deep(p) { margin: 0; }

/* Social */
.social {
  background: #0e7490;
  padding: 4rem 3rem;
  margin: 0 var(--app-margin);
  border-radius: 20px;
  text-align: center;
  animation: fadeUp 0.7s 0.2s ease both;
}
.social h2 {
  font-family: 'Playfair Display', serif;
  font-size: 2rem;
  font-weight: 400;
  color: #f0f8ff;
  margin-bottom: 2.5rem;
}
.social-links {
  display: flex;
  justify-content: center;
  gap: 1.5rem;
  flex-wrap: wrap;
}
.social-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.6rem;
  text-decoration: none;
  color: #0f2d4a;
  padding: 1.75rem 2rem;
  background: rgba(240,248,255,0.92);
  border: 1.5px solid rgba(46,134,171,0.4);
  border-radius: 20px;
  min-width: 130px;
  transition: transform 0.2s, box-shadow 0.2s;
  font-size: 0.9rem;
  letter-spacing: 0.5px;
}
.social-card:hover {
  color: #0f2d4a;
  text-decoration: none;
  transform: translateY(-4px);
  box-shadow: 0 8px 24px rgba(14,116,144,0.35);
}
.social-card:hover .social-icon {
  animation: iconBounce 0.5s ease;
}
.social-icon { font-size: 2rem; display: inline-block; }

@media (max-width: 768px) {
  .hero, .about, .social { margin: 1rem; }
  .collage { grid-template-columns: 1fr; }
  .collage-col { display: none; }
}
.craft-hero-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .65rem; }
.craft-hero-actions .cta-btn { background: #43543b; color: #fffdf4; box-shadow: none; animation: none; }
.craft-hero-actions .craft-secondary { background: #fffdf4; color: #30372b; }
.welcome, .about { background-color: #f7f1e7; }
</style>
