import {createApp,defineComponent,h,provide,ref} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHashHistory,RouterView,useRoute} from 'vue-router'
import {Constant,useDataService,useMenuStore,usePlatformStore} from '@skzz/libs-base'
import installZZForm from '@skzz/components-base'
import ElementPlus,{ElButton} from 'element-plus'
import Meeting from '../../src/views/recruitment/MeetingPanel.vue'
import Company from '../../src/views/settings/company/index.vue'
import {installPlatformBusiness} from '../../src/components/platform/install'
import 'element-plus/dist/index.css'
import '@skzz/components-base/dist/index.css'
import '@skzz/packages-base/dist/index.css'
import '../../src/styles.css'
import '../../src/components/platform/platform.css'
import '../../src/components/platform/dialogs.css'
const addresses=['合成市示例区示例路 18 号 A 座 6 楼会议室','合成市示例区科技路 26 号 B 座 3 楼会议室']
const appointment=ref<any>({id:'9007199254740993',revision:1,state:'confirmed',mode:'human',companyAddresses:addresses})
const profile={id:'1',name:'合成示例公司',summary:'仅用于界面验证',content:'公司介绍与地址列表合成资料，不连接业务服务。',contact:'合成招聘联系方式',status:'draft',revision:1,addresses}
Object.getPrototypeOf(useDataService('appointmentList')).button=function(){return {query:fixture,exec:fixture}}
async function fixture(input:Record<string,any>){const out:Record<string,any>={};for(const [key,value]of Object.entries(input)){if(key==='company.list')out[key]={data:[profile]};else if(key==='company.detail')out[key]={data:profile};else if(key==='company.save'){Object.assign(profile,value);out[key]={data:profile}}else if(key==='recruitment.meeting'){appointment.value={...appointment.value,...value,revision:appointment.value.revision+1};out[key]={data:{ok:true}}}else out[key]={data:[]}}return out}
const router=createRouter({history:createWebHashHistory(),routes:[{path:'/',redirect:'/meeting'},{path:'/company',component:Company,meta:{menuId:'companyProfile'}},{path:'/meeting',component:defineComponent({setup:()=>()=>h('section',{style:'max-width:640px;background:white;padding:24px;margin:auto'},[h(Meeting,{appointment:appointment.value})])}),meta:{menuId:'appointmentList'}}]})
const app=createApp(defineComponent({setup(){provide(Constant.KeyRoute,useRoute());provide(Constant.KeyRouter,router);return()=>h('main',{style:'height:100vh;padding:20px;display:flex;flex-direction:column;box-sizing:border-box'},[h('nav',{style:'margin-bottom:20px'},[h(ElButton,{onClick:()=>router.push('/meeting')},()=> '会议安排'),h(ElButton,{onClick:()=>router.push('/company')},()=> '公司介绍'),h('small',' 合成资料验证 · 不发送真实通知')]),h('div',{style:'flex:1;min-height:0;overflow:auto'},[h(RouterView)])])}}))
app.use(createPinia()).use(installZZForm).use(ElementPlus).use(installPlatformBusiness).use(router)
useMenuStore().setButtons({appointmentList:['meeting','autoMeeting','meetingPreview','confirmMeetingSend'].map(buttonId=>({buttonId,label:buttonId})),companyProfile:[['search','刷新版本'],['increase','新增版本'],['detail','预览'],['save','编辑草稿'],['publish','发布']].map(([buttonId,label])=>({buttonId,label,event:buttonId,type:'primary'}))} as any)
usePlatformStore().setApplication({applicationId:'hr',client:{qw:{}}} as any);usePlatformStore().setTenant({tenantId:'zz'} as any)
app.mount('#app')
