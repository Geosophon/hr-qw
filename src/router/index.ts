import { Error401, Redirect } from '@skzz/components-base'
import { configRouter, defaultBefore, pages, layoutPages, useSessionStore } from '@skzz/libs-base'
import { createRouter, type RouteRecordRaw } from 'vue-router'
import Layout from '@/layout/index.vue'
import { enterHrContext, LoginError } from '@/service/wecom-login'
import { recoverExpiredSession } from '@/service/session-expiry'
import { oauthParameters, safeLoginTarget } from '@/service/login-policy'

// The standalone application owns its view inventory. Dependency pre-bundles may
// retain an earlier glob; use the public registry so newly added menu pages resolve.
Object.assign(pages, import.meta.glob('/src/views/**/*.vue'))
Object.assign(layoutPages, import.meta.glob('/src/layout/index.vue'))

const staticRoutes: RouteRecordRaw[] = [
  {path:'/ai-digests/:digestId',name:'AiDigestDetail',component:()=>import('@/views/settings/ai-digests/Detail.vue'),meta:{hidden:true,title:'AI前沿快递',menuId:'aiDigestView'}},
  {path:'/meeting-copies/:sendId',name:'MeetingCopyDetail',component:()=>import('@/views/recruitment/MeetingCopyDetail.vue'),meta:{hidden:true,title:'会议安排抄送',menuId:'meetingCopyView'}},
  {path:'/evaluation-copies/:copyId',name:'EvaluationCopyDetail',component:()=>import('@/views/recruitment/EvaluationCopyDetail.vue'),meta:{hidden:true,title:'面试评价抄送',menuId:'evaluationCopyView'}},
  {path:'/live-interview/:appointmentId',component:()=>import('@/views/recruitment/meetings/LiveInterview.vue'),meta:{hidden:true,title:'视频面试',menuId:'interviewTaskList'}},
  {
    path: '/',
    component: Layout,
    redirect: '/dashboard',
    children: [
      {
        path: 'dashboard',
        name: 'Dashboard',
        component: () => import('@/views/dashboard/index.vue'),
        meta: { title: '工作台', menuId: 'dashboard' },
      },
    ],
  },
  { path: '/redirect/:path(.*)', component: Redirect, meta: { hidden: true } },
  { path: '/switch', component: () => import('@/views/switch.vue'), meta: { hidden: true } },
  { path: '/login', component: () => import('@/views/login.vue'), meta: { hidden: true } },
  { path: '/login/wecom', component: () => import('@/views/login.vue'), meta: { hidden: true } },
  { path: '/login/initial-password', component: () => import('@/views/initial-password.vue'), meta: { hidden: true } },
  { path: '/401', component: Error401, meta: { hidden: true } },
  { path: '/:pathMatch(.*)*', component: () => import('@/views/not-found.vue'), meta: { hidden: true, title: '页面不存在' } },
]

const router = createRouter(configRouter(staticRoutes) as Parameters<typeof createRouter>[0])
let checkedSession = ''
// 普通浏览器支持扫码，认证与权限继续由平台会话验证。
router.beforeEach(async (to) => {
  if(to.path.startsWith('/live-interview/'))to.meta.menuId=['appointmentList','meetingList','interviewTaskList'].includes(String(to.query.menu))?String(to.query.menu):'interviewTaskList'
  try {
    const callback = oauthParameters(location.href)
    if (callback.state && (callback.code || callback.error) && to.path !== '/login/wecom') {
      return { path: '/login/wecom', query: callback, replace: true }
    }
  } catch (cause) {
    return to.path === '/login' ? true : { path: '/login', query: { authError: String(cause) }, replace: true }
  }
  if (to.path.startsWith('/login')) return true
  const sessionId = useSessionStore().getSessionId
  const target = safeLoginTarget(to.fullPath)
  if (!sessionId) return { path: '/login', query: { redirect: target }, replace: true }
  if (checkedSession !== sessionId) {
    try {
      const passwordPage = await enterHrContext()
      if (passwordPage) return passwordPage
      checkedSession = useSessionStore().getSessionId
    } catch (cause) {
      if (cause instanceof LoginError && cause.code === 401) {
        checkedSession = ''
        await recoverExpiredSession(sessionId, target)
        return false
      }
      return { path: '/login', query: { redirect: target, authError: cause instanceof Error ? cause.message : '登录检查失败，请重试' }, replace: true }
    }
  }
  return true
})
// The preceding guard authenticates the employee and HR context. Copy ownership is
// checked by the server; employees without menu grants must still reach this page.
// The SDK also registers public and dynamic routes; retain the full Router API.
defaultBefore({...router, beforeEach(guard) {
  return router.beforeEach((to, from, next) => {
    if (['EvaluationCopyDetail','MeetingCopyDetail','AiDigestDetail'].includes(String(to.name))) { next(); return }
    return guard.call(undefined, to, from, next)
  })
}}, import.meta.env.VITE_APP_TITLE)

export default router
