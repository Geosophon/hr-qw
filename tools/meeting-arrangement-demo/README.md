# 会议安排界面合成验证

使用实际 MeetingPanel 与公司介绍组件；仅替换 DataService 传输，全部为合成资料，不请求业务后端、不发送消息。

在 hr-qw 启动 `pnpm dev --host 127.0.0.1 --port 1247 --strictPort`，访问 `/hr/hr-qw-test/tools/meeting-arrangement-demo/index.html`。公司介绍中编辑草稿可新增、移除地址；会议安排可切换线下、选择公司地址、修改本次地址并确认。这里的保存只在页面内存中生效。
