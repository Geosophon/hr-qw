<script setup lang="ts">
import SettingsList from '../SettingsList.vue'
</script>
<template><SettingsList model="agent" menu-id="agentList" options-key="llmModel.options" hint="业务智能体支持简历解析、初筛、职位推荐、面试流程、评价报告生成及AI前沿快递；每类维护一个配置及不可变发布版本。每个智能体可绑定多个大模型，收到请求后按选择顺序轮询；停用、未就绪或输入能力不匹配的模型会跳过。详情可设置独立并发并查看持久化队列；编辑中可交互调试，发布校验异步执行；编辑草稿不改写旧版本。"/></template>
