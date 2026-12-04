export const HR_APPLICATION_ID = 'hr'
export const HR_TENANT_ID = 'zz'

interface Tenant { tenantId?: string; tenantName?: string }
interface Application { applicationId?: string; applicationName?: string; tenants?: Tenant[] }

/** The standalone HR entry has one scope, regardless of the account's other memberships. */
export function resolveHrContext(applications: Application[]) {
  const application = applications.find(item => item.applicationId === HR_APPLICATION_ID)
  const tenant = application?.tenants?.find(item => item.tenantId === HR_TENANT_ID)
  if (!application || !tenant) throw new Error('当前账号没有 HR 应用 zz 租户的访问权限。')
  return { application, tenant }
}
