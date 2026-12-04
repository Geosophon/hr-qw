<script setup lang="ts">
import {computed} from 'vue'
import DOMPurify from 'dompurify'
import './offer-document.css'
const props=defineProps<{html?:string;text?:string}>()
const safe=computed(()=>DOMPurify.sanitize(props.html||'',{ADD_ATTR:['style'],FORBID_TAGS:['iframe','object','embed','svg','form','input'],FORBID_ATTR:['id']}))
</script>
<template><div v-if="html" class="offer-document offer-document-view" v-html="safe"/><div v-else class="offer-document offer-document-view is-plain">{{text||'尚未填写正文'}}</div></template>
<style scoped>.offer-document-view{padding:24px;background:white;border:1px solid #e2e8f0;border-radius:8px;overflow-x:auto}.is-plain{white-space:pre-wrap}@media(max-width:720px){.offer-document-view{padding:16px}}</style>
