<template>
  <main class="not-found">
    <h1>{{ text.title || 'Page not found' }}</h1>
    <p>{{ text.description || 'The page you’re looking for may have moved.' }}</p>
    <div class="missing-actions">
      <RouterLink to="/" class="cta-btn">{{ text.homeButton || 'Back to home' }}</RouterLink>
      <RouterLink to="/showcase" class="cta-btn">{{ text.showcaseButton || 'Browse the showcase' }}</RouterLink>
    </div>
  </main>
</template>

<script setup>
import { pageText } from '../api/content.js'
const text = pageText('missing')
</script>

<style scoped>
.missing-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .6rem; }
.not-found {
  margin: 3rem var(--app-margin) 4rem;
  padding: 4rem 2rem;
  background: #f0f8ff;
  border-radius: 20px;
  text-align: center;
  font-family: 'Lato', sans-serif;
}
.not-found h1 {
  font-family: 'Playfair Display', serif;
  font-weight: 400;
  font-size: clamp(2rem, 4vw, 3rem);
}
.cta-btn {
  display: inline-block;
  background: #2e86ab;
  color: #f0f8ff;
  padding: 0.8rem 2.2rem;
  border-radius: 50px;
  font-size: 0.9rem;
  letter-spacing: 2px;
  text-transform: uppercase;
  font-weight: 600;
}
.cta-btn:hover { background: #0e7490; color: #f0f8ff; text-decoration: none; }
</style>
