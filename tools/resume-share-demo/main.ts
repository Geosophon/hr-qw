import {createApp,defineComponent,h,provide} from 'vue'
import {createPinia} from 'pinia'
import {createRouter,createWebHashHistory,useRoute} from 'vue-router'
import {Constant,useDataService,useMenuStore,usePlatformStore} from '@skzz/libs-base'
import ElementPlus from 'element-plus'
import installZZForm from '@skzz/components-base'
import {installPlatformBusiness} from '../../src/components/platform/install'
import Share from '../../src/components/resume/ResumeShare.vue'
import 'element-plus/dist/index.css'
import '@skzz/components-base/dist/index.css'
import '../../src/styles.css'
const rows:any[]=[]
Object.getPrototypeOf(useDataService('applicationList')).button=function(){return {query:fixture,exec:fixture}}
async function fixture(input:Record<string,any>){const out:Record<string,any>={};for(const [key,value]of Object.entries(input)){
 if(key==='resumeShare.preview')out[key]={data:{snapshotHash:'synthetic-hash',html:'<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>body{font:15px/1.8 system-ui;background:#f2f3f5;margin:0;padding:16px}main{max-width:700px;margin:auto;background:white;padding:20px}h2{color:#1951c1;font-size:18px}</style><main><h1>张示例 · 合成简历</h1><p>前端开发工程师</p><p>联系方式已脱敏 · 仅供招聘沟通使用</p><h2>基本信息</h2><p>手机号：138****5678<br>邮箱：[邮箱已隐藏]<br>微信：[已隐藏]</p><h2>工作经历</h2><p>合成科技公司 · 前端开发<br>Vue、TypeScript、跨端项目协作</p></main>'}}
 else if(key==='resumeShare.recipients'){const options=[{value:'one',label:'李同事（合成账号）',disabled:false},{value:'two',label:'王同事（合成账号）',disabled:false},{value:'unmapped',label:'合成未关联员工 · 未关联有效企微成员',disabled:true}].filter(row=>row.label.includes(value.search||''));out[key]={data:{rows:options.slice(((value.page||1)-1)*20,(value.page||1)*20),total:options.length}}}
 else if(key==='resumeShare.mine')out[key]={data:{rows,total:rows.length}}
 else if(key==='resumeShare.create'){const row={id:'synthetic-share',foundTime:new Date().toISOString(),expiresAt:new Date(Date.now()+7*86400000).toISOString(),active:true,notifications:value.recipientIds.map((id:string)=>({id,recipientId:id,recipientName:id==='one'?'李同事':'王同事',state:id==='one'?'failed':'accepted'}))};rows.unshift(row);out[key]={data:row}}
 else if(key==='resumeShare.resend'){const row=rows.find(row=>row.id===value.id);const notice=row.notifications.find((notice:any)=>notice.id===value.noticeId);row.notifications.push({...notice,id:crypto.randomUUID(),state:'pending'});out[key]={data:row}}
 else if(key==='resumeShare.revoke'){rows[0].active=false;rows[0].revokedAt=new Date().toISOString();rows[0].notifications.forEach((n:any)=>n.state='cancelled');out[key]={data:rows[0]}}
 }return out}
const router=createRouter({history:createWebHashHistory(),routes:[{path:'/',component:defineComponent({render:()=>h('div')})}]})
const app=createApp(defineComponent({setup(){provide(Constant.KeyRoute,useRoute());provide(Constant.KeyRouter,router);return()=>h('main',{style:'padding:30px'},[h('h2','投递详情 · 合成验证'),h('p','不连接业务服务，不发送真实通知。'),h(Share,{menu:'applicationList',sourceId:'synthetic'})])}}))
app.use(createPinia()).use(installZZForm).use(ElementPlus).use(installPlatformBusiness).use(router)
useMenuStore().setButtons({applicationList:[{buttonId:'shareResume',label:'分享简历',event:'shareResume',type:'primary'}]} as any)
usePlatformStore().setApplication({applicationId:'hr',client:{qw:{}}} as any);usePlatformStore().setTenant({tenantId:'zz'} as any)
router.isReady().then(()=>app.mount('#app'))
