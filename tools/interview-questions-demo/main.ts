import {createApp,defineComponent,h,provide,ref} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHashHistory,RouterView,useRoute} from 'vue-router'
import installZZForm from '@skzz/components-base'
import {Constant,useDataService,useMenuStore,usePlatformStore} from '@skzz/libs-base'
import VxeUITable from 'vxe-table'
import ElementPlus from 'element-plus'
import * as icons from '@element-plus/icons-vue'
import {installPlatformBusiness} from '../../src/components/platform/install'
import Questions from '../../src/views/interviewers/InterviewQuestions.vue'
import Bank from '../../src/views/recruitment/InterviewQuestionBank.vue'
import {buttons,fixture} from './fixture'
import 'vxe-table/lib/style.css'
import '@skzz/components-base/dist/index.css'
import 'element-plus/dist/index.css'
import '@skzz/packages-base/dist/index.css'
import '../../src/styles.css'
import '../../src/components/platform/platform.css'
import '../../src/components/platform/dialogs.css'
const transport=Object.getPrototypeOf(useDataService('interviewTaskList'))
transport.button=function(){return this}
transport.query=fixture
transport.exec=fixture
const Prep=defineComponent({setup(){const open=ref(true);return()=>open.value?h(Questions,{task:{kind:'appointment',id:'1'},onClose:()=>open.value=false}):h('button',{onClick:()=>open.value=true},'打开面试题目')}})
const router=createRouter({history:createWebHashHistory(),routes:[{path:'/',redirect:'/questions'},{path:'/questions',component:Prep,meta:{menuId:'interviewTaskList',title:'面试题目'}},{path:'/bank',component:Bank,meta:{menuId:'interviewQuestionBank',title:'面试题库'}}]})
const app=createApp(defineComponent({setup(){provide(Constant.KeyRoute,useRoute());provide(Constant.KeyRouter,router);return()=>h('main',{style:'height:100vh;display:flex;flex-direction:column;padding:20px;box-sizing:border-box'},[h('nav',[h('a',{href:'#/questions'},'面试题目'),h('a',{href:'#/bank',style:'margin-left:24px'},'公司面试题库'),h('span',{style:'margin-left:24px'},'仅使用合成资料，不连接业务服务')]),h('section',{style:'flex:1;min-height:0;margin-top:20px'},[h(RouterView)])])}}))
app.use(createPinia()).use(VxeUITable).use(installZZForm).use(ElementPlus).use(installPlatformBusiness)
for(const component of Object.values(icons))app.component(component.name!,component)
useMenuStore().setButtons(buttons);usePlatformStore().setApplication({applicationId:'hr',client:{qw:{}}} as any);usePlatformStore().setTenant({tenantId:'zz'} as any)
app.use(router);app.mount('#app')
