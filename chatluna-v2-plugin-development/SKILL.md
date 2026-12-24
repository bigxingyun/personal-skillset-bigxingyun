---
name: chatluna-v2-plugin-development
description: 开发、迁移、排错、测试和打包 ChatLuna v2（ChatLunaV2、chatlunav2、Cordis 4）插件。适用于 chatluna-plugin-* 独立包、external 工作区及 v2 内置扩展，包括指令、群聊和私聊推送、配置表单、AI 工具、会话与 WebUI，以及将 Koishi 插件适配到 v2。普通 Koishi 插件、旧版 ChatLuna v1 和聊天机器人内部的提示词技能不单独触发。
---

# ChatLuna v2 插件开发

## 先定位宿主和实际源码

- 按用户指定目录和当前项目定位目标。检查 `CHATLUNA_V2_DIR`、当前工作区和相邻的 v2 源码目录（如 `v2-mirror-cordis4`）。通过 `packages/cli/launcher/package.json`、`packages/runtime/koishi/src`、`chatluna.template.yml` 确认源码根。若只有部署实例，依据已安装包的 `exports`、类型和实例插件树核对。不要假定用户电脑上的路径处处存在。
- 先读目标范围内的 `AGENTS.md`、包清单、入口和相关测试。参考文档里以 `../chatluna-plugin-` 开头的路径指可选的同级示例工程。没有这些工程时使用技能内的示例和宿主源码。先比较版本、构建脚本和用户指定路径，避免改错副本。
- 本技能以 `cordis4` 源码快照 `be8a3d3fe` 为基线（Node 24、Cordis 4、ChatLuna 2 alpha）。接口变动时沿“实际加载项 → 包导出 → 类型和实现 → 调用方与测试”复核。设计背景可查 `.agents/notes/implemented`，旧笔记里的路径、构建命令可能已经失效。

## 选择开发方式

| 场景 | 做法 |
| --- | --- |
| 新的独立分发插件 | 未指定位置时可在宿主旁创建 `chatluna-plugin-<slug>`。简单指令可复制 [ESM 示例目录](assets/command/) 到空目录，替换包名、插件名、命令和说明。复杂项目沿用已有 TypeScript 构建方式。 |
| 实例工作区插件 | 使用目标项目的 `external/<slug>` 和脚手架。注意 CLI 会安装依赖并可能直接修改插件树。 |
| 主仓库官方插件 | 在 `plugins/<domain>/<name>` 对照相邻包，遵循仓库约定。优先用公开扩展点，内核在 `packages/`。 |
| 迁移 Koishi 插件 | 先核对包清单触发的兼容包装、服务和加载方式，保留原配置与数据语义。明确要转为原生插件时再迁移依赖。 |

- 涉及新建、包身份、加载、构建、离线目录、市场或排错，读 [工程与交付](references/packaging.md)。
- 涉及命令、权限、消息钩子、推送、配置回写、数据库或热重载，读 [运行时开发](references/runtime.md)。
- 涉及图片卡片、中文字体、OneBot / NapCat、远程控制台或 npm 发布验证，读 [图片投递与部署排障](references/image-delivery.md)。分别检查渲染、适配器编码和平台回执。
- 涉及工具、模型、会话上下文、路由设置或控制台页面，读 [AI 与 WebUI](references/extensions.md)。

## 实现与验收

1. 入口组织为 `name`、`Config` 类型和 Schema、`inject`、`apply(ctx, config)`。原生插件使用 Cordis 4 上下文。按需注入具体服务，`chatluna`、`chat`、`koishi`、`tools` 各自独立。Schema 用 `schemastery`，需要扩展方法时用 `@chatluna/schema`。优先把业务逻辑提成能离线测试的模块。
2. 用 `ctx.inject` 挂载有条件的功能，注册与状态跟随当前 fiber。卸载时中止请求、停止调度、等待在途任务并释放资源。服务缺失、无权限或路由不明时避免产生意外副作用。
3. 先跑目标包的行为测试和构建，再验证产物。覆盖关键失败路径及至少一次卸载重载。用临时配置、模拟机器人和模拟外部 API。仅在用户要求时才改实际运行实例、向真实目标发送或发布包。
4. 简单原生指令可以运行 [指令冒烟脚本](scripts/smoke-command.mjs)。复杂插件按参考文档使用对应的真实服务测试。交付时说明修改位置、加载方式、示例配置、测试结果和仍需实机确认的行为。

```powershell
# $skill 指向本技能目录，$hostRoot 指向已安装依赖的 v2 根目录。当前目录为复制后已安装依赖的示例插件。
node "$skill/scripts/smoke-command.mjs" $hostRoot ./index.js /v2-greet '你好'
```

脚本执行受信任的入口文件，以宿主 Cordis Loader、补丁版 Koishi 和模拟 Satori 私聊验证两轮加载、单次文本回复和卸载。最后可加配置 JSON 文件路径。仅用无外部副作用的测试配置。它不隔离网络，不包含完整 ChatLuna 服务、权限策略、包名解析或 Koishi 包装器。
