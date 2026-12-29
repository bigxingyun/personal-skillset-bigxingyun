# 指令、消息、状态和配置

## 接线和生命周期

- 对照 `plugins/chat/chat-block/src/index.ts`（消息拦截）、`plugins/chat/draw/src/index.ts`（可选指令与工具）、`plugins/chat/chat-commands/src/index.ts`（指令、i18n、权限）。TS 使用 `import type { Context } from 'cordis'`，类型增强按需 `import type {} from 'koishi'`、`import type {} from '@chatluna/chat'` 等。运行时的 `inject` 仍需单独声明。
- 必须的服务放在导出的 `inject`，直接访问 `ctx.service`。仅某块功能要求服务时，用 `ctx.inject(['tools'], ctx => { … })` 并在子上下文上注册，服务消失时自动卸载。仅允许真正可选的运行时查询走 `ctx.get('service')`。新服务继承 `Service`，`super(ctx, 'snake_case')`，用 `declare module 'cordis'` 增强 Context、Events。通过 `ctx.plugin` 挂进当前上下文。
- 利用 `ctx.on`、`ctx.command`、`ctx.tools.define` 的生命周期。额外资源用 `ctx.effect(() => () => …)`，按需返回 async 清理函数。先登记清理再开始工作。卸载先停止接纳，取消请求，确认实际工作停止，再释放资源。不得只 race 一个超时 Promise 就宣称进程或资源已清理；迟到回调核对代际，不触发旧实例。
- 公开查询可在父插件内共用客户端，指令与 AI 工具分别在可选服务的子上下文中注册，避免一个服务卸载就关闭另一方仍需的客户端。单调用取消与实例卸载的区别见[数据查询与测试](data-queries.md)。
- 服务端异步链优先 await，需脱离同步事件时用 `@chatluna/utils` 的 `detached(ctx, label, fn)`。独立包无法解析该库时自行跟踪 Promise 和错误。日志用 `ctx.logger`，避免输出凭证和私聊内容。

## 命令、权限与事件选择

```ts
import type { Context } from 'cordis'
import type {} from 'koishi'
import Schema from 'schemastery'

export const name = 'chatluna-weather'
export interface Config { city: string }
export const Config: Schema<Config> = Schema.object({
  city: Schema.string().default('上海').description('默认城市')
})
export const inject = ['koishi']

export function apply(ctx: Context, config: Config) {
  ctx.command('weather-city', '显示默认城市', { owner: name })
    .action(() => config.city)
}
```

- action 返回消息会自动发送。已手动 `await session.send(...)` 时防止再返回一份。访问 session 前按实际签名判断其是否存在。`chatluna.*` 的父命令由 `packages/core/core/src/index.ts` 创建，扩展只注册自己的子命令。使用 `ctx.i18n.define` 时确保 i18n 服务可用。
- 需要判断平台回执时区分顶层与嵌套指令。避免在子命令中向真实会话额外发送，回退条件和模拟测试见[图片与消息排障](image-delivery.md)。
- 管理命令按需求设置 `authority`。涉及目标范围、角色、批量发送、持久化变更时核实当前主体和目标权限。依赖 `permissions` 时可 `await ctx.permissions.levelOf({ platform: s.platform, selfId: s.selfId, user: s.userId, guild: s.guildId, channel: s.channelId, isDirect: s.isDirect }, s)`。群角色和机器人权限的适用范围分开判断。测试低权限拒绝且状态不变。
- 事件精确语义看 `packages/chat/core/src/types.ts` 及实际触发处。`chat/before-receive` 返回 true 让 chat 忽略，后续中间件仍可能继续，返回字符串可替换送往引擎的文本。`chat/before-observe` 可单独禁止观察入史。全链屏蔽还需处理 Koishi middleware，放行时返回 `next()`。`chat/receive`、`chat/settle` 用于事后通知。
- `chat/before-reply` 是已完成、尚未显示的模型回复事件；流式更新及已通过 stream reference 送达的结束不经过它。查 `packages/chat/core/src/render/attach.ts`（`beforeReply` 附近）。`chat/before-send` 是出站 waterfall，改 `payload.content` 后 `return next()`，空内容拦截。不能将任一钩子当作所有消息/媒体的全局识别入口；不要统一返回 true。

## 主动推送与订阅

优先使用 `@chatluna/chat` 的 `chat` 服务与 `@chatluna/satori` 的 `routeOf`。见 `packages/core/satori/src/index.ts`、`packages/chat/core/src/plugins/reply/deliver.ts`。当前会话可用 `ctx.chat.send(session.route, fragment, { session })`。跨会话发送需构造目标自己的 route，不能传入来源 session。

```ts
import { routeOf } from '@chatluna/satori'
import { h } from '@satorijs/core'

// 在注入 chat 的异步处理函数内，target 已由配置 Schema 验证
const direct = target.kind === 'user'
const route = routeOf({
  platform: target.platform,
  selfId: target.selfId,
  isDirect: direct,
  guildId: target.guildId,
  userId: direct ? target.id : '',
  channelId: direct ? undefined : target.id
})
const receipt = await ctx.chat.send(route, h.text(text), { hold: false })
```

- 目标包含平台、机器人账号、私聊或频道标识、目标 ID，必要时含 guild。ID 保留字符串，多机器人无法唯一选定时保留待发送或要求配置。`private:` 是部分适配器约定。能用官方 route 构造器就不要复制 hash 实现。独立包确需自建时用真实 `routeOf` 做一致性测试。外部文本用 `h.text` 等纯文本构造器，避免被当作消息标签。
- 离线默认会抛错，`hold: true` 可能立即返回 `held: true` 和空 ID，表示框架代为等待。自管重试用 `hold: false`，防止两边重复发送。区分 `messageIds` 非空、排队、`blockedReason` 和无确认，遇到拦截不要重复尝试绕过。平台确认和用户已读是不同状态。
- 订阅按内容和完整目标分别去重、确认、重试。首次启动、退订、目标变更、机器人重连、部分失败和重启均确认语义。测试双机器人同频道 ID、目标失败、重复事件和重启；隔离正式游标。

## 配置与持久化

- 已发布配置变更考虑迁移；未发布开发版不必为不再使用的设计增加兼容层。表单优先导出 `Config`。Schemastery 提供 `object`、`array`、`union`、`intersect`、`default`、`required`、`description`、`role` 等。`.label`、`.checked` 等扩展见 `packages/core/schema/src/schema.ts`，需要同一个已扩展的 Schema 实例。业务逻辑读取 `apply` 已验证的 config。
- 指令要同步修改 WebUI 配置时，注入 `chatluna_config`。参考 `packages/runtime/config/src/{service,types,tree,writer}.ts`。使用当前 `ctx.fiber.entry` 的限定 id，不能按包名选第一个实例。用 `fileStamp()` 捕获读取时的文件版本，保留未知项，修改副本后按 Schema 校验并保存。无 loader 条目时明确报告不支持回写。

```js
const entry = ctx.fiber.entry
if (!entry) throw new Error('缺少可写配置条目')
const service = ctx.chatluna_config
const revision = service.fileStamp()
const config = structuredClone(entry.options.config ?? {})
config.city = nextCity
Config(structuredClone(config))
await service.save({ id: entry.id, options: { config }, by: name, revision })
```

- 写冲突重新读取并提示用户或合并无冲突字段。文件版本不能代替长期打开的表单草稿版本。并发写入按实例串行化。需要原地更新时核实 Cordis `internal/update` 和 `chatluna/config-change` 的职责，按实例筛选事件，成功落盘后才切换运行态。覆盖写失败、旧草稿、重复注册和重启恢复。
## 共享服务与资源

- 服务按显式能力注册、调用方身份和上下文归属管理，不接管没有提交的业务。实际工作统一准入，预算覆盖等待输入、运行、结果和临时盘；禁止管理查询/能力探测启动绕过队列的重任务。对于外部执行后端，只有可确认停止/回收才释放名额；无法观测的指标标未知或估算，不虚报独占 RSS。测试注册晚到、替换、卸载、输入快照、超预算拒绝和两个调用方的公平性。
- 高频数据、缓存和投递回执放存储。使用宿主数据库时注入 `model`、`database`，增强 `@cordisjs/plugin-database` 的 Tables，`ctx.model.extend` 建表，见 `plugins/transform/image-describe/src/database.ts`。独立 SQLite 按宿主数据目录和安全编码的实例 ID 分区，避免在包目录写数据。会话状态优先跟随 `ChatChannel`、`channel.live` 或 agent 上下文，额外 Map 设容量和清理策略。
