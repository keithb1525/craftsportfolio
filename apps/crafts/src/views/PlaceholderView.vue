<template>
  <main class="placeholder">
    <h1>{{ $route.meta.title }}</h1>
    <p>Route <code>{{ $route.fullPath }}</code> — page view is ported in step 3.</p>
  </main>
</template>

<style scoped>
.placeholder {
  margin: 3rem var(--app-margin);
  padding: 3rem;
  background: #f0f8ff;
  border-radius: 20px;
  text-align: center;
}
</style>
