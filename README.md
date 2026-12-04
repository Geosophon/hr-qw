AI前沿快递新增基础设置列表、设置弹窗与固定详情入口，设置各类数量、提示词和接收人后可定时或立即生成发送。开发库迁移已完成且复检差异0，启用需更新运行服务、发布资讯智能体、保存设置并打开服务器开关，详见[接口与操作](../docs/20261106-开发-AI前沿快递/接口与启用说明.md)。

职位面试官配置（2026-11-02）：职位管理独立“配置面试官”，面试官管理和本人设置改为具体职位，三种职位状态均支持配置；撤销重发不清空名单。须先完成后端迁移并协调更新，开发库已迁移，运行服务及页面尚未升级。合成验证入口为开发服务下 `/tools/interviewer-job-demo/index.html`；相关交互回归 `node --test tools/test-interviewer-job-scope.mjs tools/test-interview-interest.mjs tools/test-interview-participants.mjs`。详见[接口操作](../docs/20261102-开发-面试官精确职位范围/接口与操作说明.md)。

面试任务支持流式出题、人工编辑、跨批题目篮和最终确认，逐题保留所属职位；招聘管理新增只读面试题库查询。建议用时统一使用分钟，支持1.5分钟。类型检查、测试构建和合成页面验收通过；开发库升级和菜单权限已按授权完成，复检差异0；代码尚未发布，其他环境须先按[升级说明](../docs/20261028-开发-面试题目与公司题库/接口与操作说明.md)完成数据库与菜单权限升级。合成预览位于 `tools/interview-questions-demo`。

面试安排中新建面试选择简历后，仅在存在当前有效面试意愿时弹出意向面试官名单；可选定一人并切换人工面试，也可忽略后按原流程匹配。无意愿不弹窗。从投递管理进入时保留已选择或忽略的结果。PC与独立移动端一致，后端同时返回可选状态及不可安排原因；不改已有安排，无需数据迁移。

面试官新增独立“初筛通过简历”页面，可表达/取消本人面试意愿；HR在投递管理查看意愿并按阶段显示“安排面试”，跳转后自动打开原新增框并预填投递、轮次和可选面试官。PC、独立移动端均已实现。开发库已于2026-10-28完成菜单开通及面试官角色授权，复检差异0；已有会话退出重登刷新菜单。其他环境仍须先在hr-server使用operator Python运行 `python3 -m tools.migrations.interview_interest_migration` 预检，确认目标后 `--apply`，不新增真实员工角色。详见[接口与操作](../docs/20261028-开发-面试意愿与投递快捷排期/接口与操作说明.md)。

# hr-qw

面试评价提供可选抄送与提交后追加；通知进入隐藏的 `/evaluation-copies/:copyId` 只读页面，展示简历原件和本次评价。当前租户 HR 应用全部有效员工均可选择，无需角色或按钮权限；通知详情使用独立路由，员工登录后按本人接收记录校验。环境覆盖 `auth-config.excludes` 时须保留 `evaluationCopyView/detail` 和 `evaluationCopyView/download`。定向交互验证：`node --test tools/test-evaluation-copies.mjs`。后端兼容迁移及会话配置见[操作说明](../docs/20261026-开发-面试评价抄送/接口与操作说明.md)。


新增LiveKit面试工作台和“面试会议”管理页，保留原会议渠道。面试官入会仅启用麦克风，摄像头由本人手动打开；重连/刷新/设备接管后恢复关闭。支持候场准入、实时文字修订、简历、私有笔记、评价和授权照片。需要配套后端迁移与菜单按钮授权；本次未部署真实会议，见[配置与操作](../docs/20261024-开发-LiveKit面试渠道/接口与操作说明.md)。


工程启动、已验证能力和后续范围见[项目说明](../README.md)。

企微通知及日程继续使用后端 `hr.notify.employee-base-url` 指向的统一入口。页面在加载 PC 应用和发起登录前识别设备：Android、iPhone、iPad（含桌面 UA）进入移动端，桌面企微及普通 PC 浏览器保留 PC 页面。生产路径 `/hr/hr-qw/` 对应 `/hr/hr-mobile/`，测试路径 `/hr/hr-qw-test/` 对应 `/hr/hr-mobile-test/`，完整保留业务路由、查询参数及字符串 ID；历史通知同样适用。开发模式默认进入同主机 1240 端口的移动工程，需同时启动 `hr-mobile`。

自定义部署目录可在构建环境设置 `VITE_APP_MOBILE_ENTRY_URL=/自定义移动目录/`（或同协议、同主机的完整地址，可指定开发端口），不带查询参数或 hash；修改后重新构建 PC 端。移动入口必须已部署，且移动端企微登录应用的回调配置须与移动目录一致。已有 `code/state/error` 的授权回调继续由原应用处理，避免跨端丢失授权凭据。发布 PC 构建后入口分流才会生效；回滚 PC 构建可恢复原入口。

设备入口回归：`node --test tools/test-device-entry.mjs tools/test-wecom-login.mjs`。

登录框右上角可切换账号密码和企业微信扫码登录。普通浏览器在生产环境默认展示扫码，开发/测试环境默认展示账号；企业微信内继续自动网页授权。二维码使用当前环境 `VITE_APP_WECOM_REALM` / `VITE_APP_WECOM_METHOD` 指向的平台“企业微信 → HR智能招聘系统”应用，通过平台返回的 CorpID、AgentID、回调地址和一次性 state 加载官方内嵌扫码页，不另配应用密钥。

电脑和手机企微通过 UA 的 `wxwork` 标记识别，企微内优先自动登录，历史调试码不覆盖这一判断。平台返回官方 `qrConnect` 地址时，企微分支在校验端点、state 和回调后，使用同一 CorpID、AgentID、回调及 state 构造 `snsapi_base` 网页授权链接；已返回 OAuth 时保留原 scope。普通浏览器仍使用原扫码/账密方式，无需切换平台应用的扫码配置。服务端继续验证原 requestProof、企微身份和平台权限。

扫码页支持刷新、过期提示和失败重试，校验 iframe 来源、回调地址、state 和浏览器 requestProof；未关联的成员沿用平台账号登录并绑定流程。

管理端平台 session 有效期为 1 小时（服务端 `zz.platform.sd.session.expire: 60`、`unit: 4`，单位为分钟）。接口返回 HTTP 401 或业务码 401 时，普通浏览器弹出“登录超时”，点击确认后进入登录页；企业微信内自动重新授权，登录成功后回到原业务页面并保留查询参数。并发失效请求只触发一次处理，迟到的旧会话响应不会清除新会话。文件票据失效和无权限（403）仍由各自业务处理。

企微回调地址默认由当前页面的域名、实际访问路径与 `/#/login/wecom` 组成：打开 `/hr/hr-qw/` 时使用 `https://www.example.invalid/hr/hr-qw/#/login/wecom`，打开 `/hr/hr-qw-test/` 时使用 `https://www.example.invalid/hr/hr-qw-test/#/login/wecom`。`.env.development`、`.env.test`、`.env.production` 均提供 `VITE_APP_WECOM_REDIRECT_PATH`，留空跟随当前页面，填写 `/hr/hr-qw` 等应用部署路径可显式覆盖。此项不包含域名、查询参数或 hash；`VITE_APP_CONTEXT_PATH` 继续负责构建资源路径。环境项修改后需重新构建。

平台中该环境 `VITE_APP_WECOM_METHOD` 对应企微应用的「回调地址」须保存相同的完整地址；前端不覆盖平台返回的回调地址，配置不一致时继续提示并阻止登录。本地 development 内嵌扫码可沿用平台配置的正式 HTTPS 域名，但部署路径和回调路由必须相同；官方 iframe 消息在原标签页完成验证，不将浏览器 proof 传给外部页面。真实成员扫码、应用可信域及成员权限仍需实际验收。

认证回归：`node --test tools/test-login-policy.mjs tools/test-wecom-login.mjs tools/test-wecom-qr-panel.mjs tools/test-session-access.mjs tools/test-session-expiry.mjs`；类型与构建：`pnpm typecheck`、`pnpm build:test`、`pnpm build`。

使用手册独立取自 `docs/manual-pc.md`，只包含 PC 管理端操作；配图取自 `docs/images/manual/`。
