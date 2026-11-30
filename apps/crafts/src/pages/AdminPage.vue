<template>
  <div class="adm">
    <p v-if="demo" class="adm-demo">Local demo mode: nothing here is real and no email is sent.</p>

    <header class="adm-bar">
      <h1>{{ site.siteName }} admin</h1>
      <div v-if="session.status === 'signed-in'" class="adm-user">
        <span>{{ session.email }}</span>
        <button type="button" class="adm-btn adm-btn--ghost" @click="signOut">Sign out</button>
      </div>
    </header>

    <main class="adm-main">
      <p v-if="session.status === 'checking'" role="status">Checking your session…</p>
      <AdminLogin v-else-if="session.status !== 'signed-in'" />
      <AdminDashboard v-else />
    </main>
  </div>
</template>

<script setup>
import { onMounted } from 'vue'
import site from '../content/site.json'
import { session, restoreSession, signOut } from '../admin/session.js'
import AdminLogin from '../admin/AdminLogin.vue'
import AdminDashboard from '../admin/AdminDashboard.vue'
import '../admin/admin.css'

const demo = import.meta.env.DEV && import.meta.env.VITE_MOCK_API === 'true'

onMounted(() => {
  if (session.status === 'checking') restoreSession()
})
</script>
