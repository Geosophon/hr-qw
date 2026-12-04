import {createApp,defineComponent,h,ref,provide} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHashHistory,useRoute} from 'vue-router'
import {Constant,useDataService,useMenuStore} from '@skzz/libs-base'
import ElementPlus from 'element-plus'
import 'element-plus/dist/index.css'
import MeetingPanel from '../../src/views/recruitment/MeetingPanel.vue'
import {appointment,fixture} from './fixture'
Object.getPrototypeOf(useDataService('appointmentList')).button=function(){return {query:fixture,exec:fixture}}
const router=createRouter({history:createWebHashHistory(),routes:[{path:'/:pathMatch(.*)*',component:{render:()=>null}}]})
const app=createApp(defineComponent({setup(){const row=ref({...appointment});provide(Constant.KeyRoute,useRoute());provide(Constant.KeyRouter,router);return()=>h('main',{style:'max-width:900px;margin:24px auto;padding:16px;font-family:sans-serif;box-sizing:border-box'},[h('h2','会议安排 · 合成验证'),h('p','所有资料均为合成数据，不连接业务服务或发送真实消息。'),h(MeetingPanel,{appointment:row.value,onChanged:()=>row.value={...appointment}})])}}))
app.use(createPinia());app.use(ElementPlus);useMenuStore().setButtons({appointmentList:['detail','meeting','confirmMeetingSend','meetingPreview'].map(buttonId=>({buttonId,label:buttonId}))} as any);app.use(router);app.mount('#app')
