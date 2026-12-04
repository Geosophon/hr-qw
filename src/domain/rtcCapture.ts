interface CaptureEnvironment {
  isSecureContext?: boolean
  navigator?: {mediaDevices?: {getUserMedia?: unknown}}
}

/** Check the actual API: HTTP remains usable when the browser exposes capture. */
export function requireRtcCapture(environment: CaptureEnvironment = globalThis): void {
  if (typeof environment.navigator?.mediaDevices?.getUserMedia === 'function') return
  if (environment.isSecureContext === false) {
    throw new Error('当前HTTP页面无法采集摄像头和麦克风。手机请使用设备信任的HTTPS入口；电脑本机可通过localhost测试。')
  }
  throw new Error('当前浏览器未提供摄像头和麦克风采集功能，请使用支持音视频采集的浏览器。')
}

export function rtcCaptureError(cause: unknown, device = '摄像头或麦克风'): string {
  const name = cause && typeof cause === 'object' && 'name' in cause ? String(cause.name) : ''
  if (name === 'NotAllowedError' || name === 'PermissionDeniedError' || name === 'SecurityError') {
    return `${device}使用未获允许，请检查浏览器站点权限和手机/电脑的系统权限。`
  }
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return `未检测到可用的${device}，请检查设备连接。`
  if (name === 'NotReadableError' || name === 'TrackStartError') return `${device}被占用或无法启动，请关闭其他使用该设备的应用后重试。`
  if (name === 'OverconstrainedError') return `${device}无法满足当前采集要求，请尝试其他设备。`
  return cause instanceof Error ? cause.message : `无法使用${device}，请稍后重试。`
}
