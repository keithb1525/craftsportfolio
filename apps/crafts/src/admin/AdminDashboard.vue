<template>
  <div>
    <nav class="adm-tabs" aria-label="Admin sections">
      <button type="button" :aria-current="tab === 'showcase' ? 'page' : undefined" @click="switchTab('showcase')">Showcase</button>
      <button type="button" :aria-current="tab === 'pages' ? 'page' : undefined" @click="switchTab('pages')">Pages</button>
      <button type="button" :aria-current="tab === 'messages' ? 'page' : undefined" @click="switchTab('messages')">Messages</button>
      <button type="button" :aria-current="tab === 'users' ? 'page' : undefined" @click="switchTab('users')">Users</button>
      <button type="button" :aria-current="tab === 'settings' ? 'page' : undefined" @click="switchTab('settings')">Contact settings</button>
    </nav>

    <MessagesPanel v-if="tab === 'messages'" />
    <SettingsPanel v-else-if="tab === 'settings'" />
    <UsersPanel v-else-if="tab === 'users'" />
    <PagesEditor v-else-if="tab === 'pages'" ref="pagesEditor" />
    <ContentEditor v-else ref="itemsEditor" />
  </div>
</template>

<script setup>
import { ref } from 'vue'
import MessagesPanel from './MessagesPanel.vue'
import SettingsPanel from './SettingsPanel.vue'
import UsersPanel from './UsersPanel.vue'

import ContentEditor from './ContentEditor.vue'
import PagesEditor from './PagesEditor.vue'

const tab = ref('showcase')
const itemsEditor = ref(null)
const pagesEditor = ref(null)
function switchTab(next) {
  if (tab.value === next) return
  if (itemsEditor.value?.confirmItemLeave() === false || pagesEditor.value?.confirmLeave() === false) return
  tab.value = next
}
</script>
