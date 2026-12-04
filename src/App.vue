<script setup lang="ts">
import { Constant, usePlatformStore } from '@skzz/libs-base'
import { provide } from 'vue'
import { RouterView, useRoute, useRouter } from 'vue-router'
import DetailBackToTop from './components/platform/DetailBackToTop.vue'

const platformStore = usePlatformStore()
platformStore.setProjectAppId(import.meta.env.VITE_APP_APPLICATION_ID)
platformStore.setProjectClient(import.meta.env.VITE_APP_CLIENT_ID)

provide(Constant.KeyRouter, useRouter())
provide(Constant.KeyRoute, useRoute())
</script>

<template>
  <RouterView />
  <DetailBackToTop />
</template>
