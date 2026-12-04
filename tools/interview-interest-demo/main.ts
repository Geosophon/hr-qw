import {createApp,defineComponent,h,provide} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHashHistory,RouterView,useRoute} from 'vue-router'
import installZZForm from '@skzz/components-base'
import {Constant,useDataService,useMenuStore,usePlatformStore} from '@skzz/libs-base'
import VxeUITable from 'vxe-table'
import 'vxe-table/lib/style.css'
import ElementPlus,{ElButton} from 'element-plus'
import * as icons from '@element-plus/icons-vue'
import {installPlatformBusiness} from '../../src/components/platform/install'
import Pool from '../../src/views/interviewers/ResumePool.vue'
import Board from '../../src/views/recruitment/RecruitmentBoard.vue'
import {buttonsByMenu,fixture} from './fixture'
import '@skzz/components-base/dist/index.css'
import 'element-plus/dist/index.css'
import '@skzz/packages-base/dist/index.css'
import '../../src/styles.css'
import '../../src/components/platform/platform.css'
import '../../src/components/platform/dialogs.css'
Object.getPrototypeOf(useDataService('resumePool')).button=function(){return {query:fixture,exec:fixture}}
const router=createRouter({history:createWebHashHistory(),routes:[{path:'/',redirect:'/pool'},{path:'/pool',component:Pool,meta:{menuId:'resumePool',title:'初筛通过简历'}},{path:'/applications',component:Board,props:{kind:'applications'},meta:{menuId:'applicationList',title:'投递管理'}},{path:'/recruitment/appointments',component:Board,props:{kind:'appointments'},meta:{menuId:'appointmentList',title:'面试安排'}}]})
const app=createApp(defineComponent({setup(){provide(Constant.KeyRoute,useRoute());provide(Constant.KeyRouter,router);return()=>h('main',{style:'height:100vh;padding:20px;box-sizing:border-box;display:flex;flex-direction:column'},[h('nav',{style:'padding-bottom:16px'},[h(ElButton,{onClick:()=>router.push('/pool')},()=> '面试官 · 初筛通过简历'),h(ElButton,{onClick:()=>router.push('/applications')},()=> 'HR · 投递管理'),h('small',' 合成资料验证，不连接业务服务')]),h('section',{style:'flex:1;min-height:0'},[h(RouterView,{},{default:({Component,route}:any)=>Component?h(Component,{key:route.path}):null})])])}}))
app.use(createPinia());app.use(VxeUITable);app.use(installZZForm);app.use(ElementPlus);app.use(installPlatformBusiness)
for(const component of Object.values(icons))app.component(component.name!,component)
useMenuStore().setButtons(buttonsByMenu)
usePlatformStore().setApplication({applicationId:'hr',client:{qw:{}}} as any);usePlatformStore().setTenant({tenantId:'zz'} as any)
app.use(router);app.mount('#app')
