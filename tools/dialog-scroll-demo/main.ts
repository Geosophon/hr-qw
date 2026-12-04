import {createApp,defineComponent,h,ref} from 'vue'
import {createPinia} from 'pinia'
import {useDataService,useMenuStore} from '@skzz/libs-base'
import ElementPlus,{ElButton,ElDialog,ElInput} from 'element-plus'
import Meeting from '../../src/views/recruitment/MeetingPanel.vue'
import 'element-plus/dist/index.css'
import '../../src/styles.css'
import '../../src/components/platform/platform.css'
import '../../src/components/platform/dialogs.css'
const invitation=Array.from({length:12},(_,i)=>`第 ${i+1} 项合成面试说明：请按约定时间参加面试，准备项目经历和问题。`).join('\n')
const appointment={id:'synthetic-scroll',revision:1,state:'confirmed',mode:'human',meetingMode:'online',meetingProvider:'manual',meetingUrl:'https://example.invalid/meeting',meetingInvitation:invitation,companyAddresses:['合成地址，不发送真实通知']}
Object.getPrototypeOf(useDataService('appointmentList')).button=function(){return {query:async(input:Record<string,unknown>)=>Object.fromEntries(Object.keys(input).map(key=>[key,{data:key==='meetingArrangement.history'?{items:[],legacy:[]}:[]}])),exec:async()=>{throw Error('合成页面不执行发送')}}}
const App=defineComponent({setup(){
 const opened=ref(false),kind=ref('meeting'),nested=ref(false),short=ref(false)
 function open(next:string){kind.value=next;opened.value=true}
 const buttons=()=>h('footer',[h(ElButton,{onClick:()=>opened.value=false},()=> '关闭'),h(ElButton,{onClick:()=>nested.value=true},()=> '打开嵌套弹窗')])
 return()=>h('main',{style:'padding:24px'},[
  h('h1','弹窗内部滚动 · 合成验证'),h('p','仅使用合成内容，不连接业务服务。'),
  ...[['meeting','会议安排'],['generic','长配置表单'],['full','全屏文件详情'],['short','短表单']].map(([value,label])=>h(ElButton,{onClick:()=>{short.value=value==='short';open(value)}},()=>label)),
  h(ElDialog,{modelValue:opened.value,'onUpdate:modelValue':(v:boolean)=>opened.value=v,title:kind.value==='meeting'?'会议安排':'合成内容验证',class:kind.value==='meeting'?'hr-content-dialog meeting-arrangement-dialog':undefined,width:kind.value==='meeting'?'min(1080px,96vw)':'min(800px,96vw)',fullscreen:kind.value==='full',appendToBody:true,destroyOnClose:true},
   {default:()=>kind.value==='meeting'?h(Meeting,{appointment}):h('section',Array.from({length:short.value?1:35},(_,i)=>h('p',[h('label',`第 ${i+1} 项合成配置`),h(ElInput,{placeholder:'仅用于检查表单滚动'})]))),footer:buttons}),
  h(ElDialog,{modelValue:nested.value,'onUpdate:modelValue':(v:boolean)=>nested.value=v,title:'嵌套选择列表',width:'min(720px,96vw)',appendToBody:true},{default:()=>Array.from({length:45},(_,i)=>h('p',`合成选项 ${i+1}`)),footer:()=>h(ElButton,{onClick:()=>nested.value=false},()=> '完成选择')})
 ])
}})
const app=createApp(App).use(createPinia()).use(ElementPlus)
useMenuStore().setButtons({appointmentList:['meeting','meetingPreview'].map(buttonId=>({buttonId,label:buttonId}))} as any)
app.mount('#app')
