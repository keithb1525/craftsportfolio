<template>
  <footer class="footer">
    <div class="footer-container">
      <p v-if="slogan" class="footer-slogan">{{ slogan }}</p>
      <p>&copy; {{ year }} {{ siteName }}. All rights reserved.</p>
    </div>
  </footer>
</template>

<script setup>
import site from '../content/site.json'

const siteName = site.siteName
const slogan = site.siteSlogan
const year = new Date().getFullYear()
</script>

<style scoped>
.footer {
  background: #3d2e25;
  color: #c8d8c4;
  padding: 2.5rem 0;
  text-align: center;
  font-family: 'Lato', sans-serif;
  font-size: 0.85rem;
  letter-spacing: 1px;
}
.footer-container {
  max-width: 1200px;
  margin: 0 auto;
  padding: 0 20px;
}
.footer-slogan {
  font-style: italic;
  opacity: 0.7;
  margin-bottom: 0.4rem;
}
</style>
