---
name: chatluna-v2-plugin-development
description: 开发、迁移、审查和排查 ChatLuna v2（Cordis 4）插件，含独立 chatluna-plugin-*、external 工作区、原生扩展、指令、AI 工具、WebUI、媒体与消息投递、宿主集成及发布包验证。不用于普通 Koishi 插件或 ChatLuna v1。
---

# ChatLuna v2 插件开发

## 先确认实际宿主

1. 定位用户指定的源码、实例与插件入口，读适用的 AGENTS.md、manifest 和现有测试。区分独立包、主仓库、编译目录与服务正在运行的版本。
2. 在要测试的环境执行 `node "$SKILL_DIR/scripts/inspect-host.mjs" "$HOST_DIR"`（变量代表实际路径）。它只读报告宿主提交、Node、依赖版本和模块解析位置；不读用户配置、不加载插件。对照目标宿主源码和包导出，不能用 v1 或旧镜像文档推断 v2。
3. 参考基线：Node 24、Cordis 4、v2 快照 56f0e4a（2026-12-29）。如果目标版本不同，先看实际定义和调用处。只读取下表与任务相关的资料。

## 任务入口

| 任务 | 参考 |
| --- | --- |
| 独立包、原生/Koishi 兼容、市场清单、构建、加载 | [工程与加载](references/packaging.md) |
| 指令、事件、服务注入、权限、配置、订阅、生命周期 | [运行时](references/runtime.md) |
| API 数据、统计口径、缓存、并发、取消、限流 | [查询与测试](references/data-queries.md) |
| 模型工具、对话上下文、WebUI | [AI 与 WebUI](references/extensions.md) |
| 图像/媒体资源、字体、卡片、OneBot、NapCat | [图片与投递](references/image-delivery.md) |
| 干净安装、跨平台部署、验证、回滚、发布 | [交付](references/release.md) |

## 实现的硬约束

- 新插件用原生 Cordis 契约；可选服务用 `ctx.inject([...], child => ...)`，只在注入上下文注册。避免靠加载顺序、兼容层副作用或捕获过期服务引用。停止接受任务、取消并等待真实工作停止后再释放资源；测试缺失依赖、晚加载、重载和异常路径。
- 按项目定位选择最小改动。业务逻辑与框架接入分层，媒体/网络等重任务的并发与资源必须有界。共享服务提供能力，不替调用方定义业务意图。拒绝或降级要使开发者可判断原因，不能绕过明确限额。
- 有真实产出就检验产出，不只看类型通过：命令与工具结果、实际字形/图片、任务归属、消息回执、干净包和宿主加载是不同证据。未授权的生产切换、真实消息、提交/推送和发布不能随测试自动执行。

## 直接复用

`$SKILL_DIR` 指本文件目录；`$HOST_DIR` 指已经安装依赖的实际宿主。将路径换成真实值，使用当前环境的 shell。

- [ESM 指令模板](assets/command/index.js) / [package.json](assets/command/package.json)：从源码外的副本验证，依赖及入口以实际项目为准。
- `node "$SKILL_DIR/scripts/smoke-command.mjs" "$HOST_DIR" ./index.js /v2-greet "你好" --both`：真实 Cordis Loader + 宿主 Koishi、模拟私聊和群聊，验证两轮装卸；可选 `--png` 检查内联 PNG 与真实 OneBot 编码。仅执行可信且无外部副作用的插件入口；不等于完整宿主或真实平台投递。
- `node "$SKILL_DIR/scripts/verify-package.mjs" "$ARCHIVE" --source .`：检查实际 npm 归档和入口字节；安装时另测包名解析、可选依赖及真实宿主，参数见交付参考。
