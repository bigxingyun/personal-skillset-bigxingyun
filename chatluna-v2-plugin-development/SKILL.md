---
name: chatluna-v2-plugin-development
description: 开发、迁移、调试、测试和发布 ChatLuna v2（ChatLunaV2、Cordis 4）插件。适用于 chatluna-plugin-* 独立包、external 工作区和 v2 内置扩展，涵盖指令、数据查询、AI 工具、WebUI、图片卡片、OneBot 与 NapCat 联调、订阅和 npm 交付。仅开发普通 Koishi 插件、ChatLuna v1 或机器人内部提示词时不触发。
---

# ChatLuna v2 插件开发

## 确认任务与实例

- 先区分调研、方案、开发、排障、部署、发布。只要方案时交付可审阅的范围、样例、数据依据与验收标准。延续已有项目时核对最近约定、未提交改动和现有功能，避免重复实现。按需查询和主动推送分别处理。
- 从用户指定目录、当前工作区、`CHATLUNA_V2_DIR` 或相邻镜像定位源码。读适用的 `AGENTS.md`、清单、入口和行为测试。通过 `packages/cli/launcher/package.json`、`packages/runtime/koishi/src`、`chatluna.template.yml` 确认宿主。分清独立 Git 仓库、构建目录、离线副本和服务实际加载路径。
- 参考基线为 Node 24、Cordis 4、ChatLuna 2 alpha 快照 `e947310b`。以目标实例的插件树、包导出、实际实现和测试为准。参考文档中的宿主源码路径相对宿主根，`../chatluna-plugin-*` 是可选同级案例。没有案例工程时直接用本技能和目标宿主。

## 按问题选择资料

| 遇到的任务 | 优先查阅 |
| --- | --- |
| 创建独立包、工作区、主仓库插件，迁移 Koishi，排查加载、市场识别和离线安装 | [工程与加载](references/packaging.md) · [ESM 指令模板](assets/command/) |
| 指令、权限、消息钩子、配置回写、持久化、订阅或热重载 | [运行时开发](references/runtime.md) |
| 第三方 API、自然语言、时间序列、缓存、限流、跨会话共用请求 | [数据查询与测试](references/data-queries.md) |
| 模型工具、对话上下文、路由和 WebUI 扩展 | [AI 与 WebUI](references/extensions.md) |
| 图片布局、字体、群聊无响应、OneBot 编码、NapCat 登录和回执 | [图片与消息排障](references/image-delivery.md) |
| 版本号、打包隔离、服务器验证、控制台访问、回退和 npm 发布 | [部署与发布](references/release.md) |

## 实现与验收

1. 独立插件优先沿用目标项目构建方式。新建时可在宿主旁建 `chatluna-plugin-<slug>`，使用读者能识别的业务名，替换模板中的包名、插件名、命令和说明。实例工作区使用 `external/<slug>`，官方插件对照 `plugins/<domain>/<name>`。迁移前核对兼容包装和原配置。
2. 原生入口导出 `name`、`Config`、`inject`、`apply(ctx, config)`。Schema 可用 `schemastery`，扩展方法看 `@chatluna/schema`。按需注入 `chatluna`、`chat`、`koishi`、`tools`。可选功能用 `ctx.inject`，注册跟随当前 fiber。卸载时停止调度、中止请求、等待在途任务并释放资源。
3. 先测业务和失败路径，再测实际宿主的加载、回复、卸载与重载。把同次查询的文字、图片、工具结果对齐。变更指令、配置或版本时同步帮助、README、包清单和适用的锁文件。
4. 区分本地模拟、服务器真实数据、平台实发、消息回读和用户端目视确认。按用户指定范围操作。若约定先实机验证再发布，验证失败或缺少关键证据时保留候选包并说明阻塞。未授权的实发、部署、推送仓库或发布不随测试自动执行。

## 可直接使用的检查

```powershell
# 在已安装依赖的模板副本中运行。$skill 指向本技能，$hostRoot 指向已安装依赖的 v2 宿主。
node "$skill/scripts/smoke-command.mjs" $hostRoot ./index.js /v2-greet '你好' --both
# 在目标包根目录核对一份明确选定的 npm 归档。更多参数见部署与发布。
node "$skill/scripts/verify-package.mjs" $archive --source .
```

[指令冒烟脚本](scripts/smoke-command.mjs) 使用真实 Cordis Loader、宿主 Koishi 和模拟 Satori 会话。默认仅私聊，`--both` 增加群聊，`--png` 验证内联 PNG 和宿主 OneBot 编码。仅执行可信、无外部副作用的入口和配置。脚本不隔离网络，也不覆盖完整 ChatLuna 服务、生产权限、包名解析或 QQ 真实入站。[归档校验脚本](scripts/verify-package.mjs) 只读本地文件，无需发布凭据。
