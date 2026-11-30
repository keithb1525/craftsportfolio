<template>
  <div id="page-builder">
    <template v-if="!$route.meta.bare">
      <a href="#main-content" class="skip-link">Skip to content</a>
      <NavBar :menu-items="site.menu" />
    </template>
    <div id="main-content" tabindex="-1">
      <RouterView />
    </div>
    <FooterComponent v-if="!$route.meta.bare" />
  </div>
</template>

<script setup>
import site from './content/site.json'
import NavBar from './components/NavBar.vue'
import FooterComponent from './components/FooterComponent.vue'
</script>

<style scoped>
.skip-link {
  position: absolute;
  left: 1rem;
  top: -3rem;
  z-index: 200;
  padding: 0.5rem 1rem;
  background: #f0f8ff;
  color: #0f2d4a;
  border-radius: 8px;
  transition: top 0.2s;
}
.skip-link:focus { top: 1rem; }
#main-content:focus { outline: none; }
</style>
