<script setup lang="ts">
import {ref,watch,onBeforeUnmount} from 'vue'
import type {Track} from 'livekit-client'
const props=defineProps<{video?:Track;audio?:Track;local?:boolean;label:string}>()
const videoEl=ref<HTMLVideoElement>(),audioEl=ref<HTMLAudioElement>()
watch(()=>[props.video,props.audio,videoEl.value,audioEl.value] as const,([video,audio,v,a],old)=>{if(old?.[0]&&old[2])old[0].detach(old[2]);if(old?.[1]&&old[3])old[1].detach(old[3]);if(video&&v)video.attach(v);if(audio&&a)audio.attach(a)},{flush:'post',immediate:true})
onBeforeUnmount(()=>{if(props.video&&videoEl.value)props.video.detach(videoEl.value);if(props.audio&&audioEl.value)props.audio.detach(audioEl.value)})
</script>
<template><article class="rtc-tile"><video ref="videoEl" v-show="video" :muted="local" autoplay playsinline/><div v-if="!video" class="rtc-avatar">{{label}}<small>摄像头已关闭</small></div><audio ref="audioEl" autoplay/><span class="rtc-name">{{label}}{{local?'（我）':''}}</span></article></template>
<style scoped>.rtc-tile{position:relative;min-height:180px;background:#152238;color:white;border-radius:12px;overflow:hidden}.rtc-tile video{width:100%;height:100%;max-height:52vh;object-fit:contain}.rtc-name{position:absolute;bottom:8px;left:10px;background:#0008;border-radius:5px;padding:3px 8px}.rtc-avatar{min-height:180px;display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:22px}.rtc-avatar small{font-size:12px;opacity:.7;margin-top:10px}</style>
