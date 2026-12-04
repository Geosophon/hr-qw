# 面试意愿合成预览

仅使用本地合成transport，不连接业务服务、不创建真实面试或发送通知。

在hr-qw启动开发服务后访问 `<开发地址>/tools/interview-interest-demo/index.html`。提供独立面试官简历池、HR投递管理，以及跳转并预填原排期框；包含有意愿、无意愿、已预约三种投递与不可选择人员。

移动端使用hr-mobile现有 `tests/native-fixture.html#/pool`、`#/applications` 入口。夹具代码不进入应用生产入口。
