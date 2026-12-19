<template>
  <div>
    <nav class="adm-tabs" aria-label="Admin sections">
      <button type="button" :aria-current="tab === 'showcase' ? 'page' : undefined" @click="tab = 'showcase'">Showcase</button>
      <button type="button" :aria-current="tab === 'pages' ? 'page' : undefined" @click="tab = 'pages'">Pages</button>
      <button type="button" :aria-current="tab === 'messages' ? 'page' : undefined" @click="tab = 'messages'">Messages</button>
      <button type="button" :aria-current="tab === 'users' ? 'page' : undefined" @click="tab = 'users'">Users</button>
      <button type="button" :aria-current="tab === 'settings' ? 'page' : undefined" @click="tab = 'settings'">Contact settings</button>
    </nav>

    <MessagesPanel v-if="tab === 'messages'" />
    <SettingsPanel v-else-if="tab === 'settings'" />
    <UsersPanel v-else-if="tab === 'users'" />
    <ContentEditor v-else :key="tab" :mode="tab === 'showcase' ? 'items' : 'pages'" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import MessagesPanel from './MessagesPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import UsersPanel from './UsersPanel.vue'

import ContentEditor from './ContentEditor.vue'

const tab = ref('showcase')
</script>
