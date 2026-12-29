# AI、会话与 WebUI 扩展

## 为模型提供工具

同一查询兼有指令和工具时，共用业务函数与缓存。按[数据查询与测试](data-queries.md)分离工具结果和卡片模型。分别验证框架调用是否成功与业务返回是否有数据，工具执行成功也可能返回业务错误。模拟权限拒绝时断言查询函数没有被调用。

读 `packages/tool/core/src/{types,spec,service,run}.ts` 和 `plugins/background/background/src/tools.ts`。如果只有这一项能力，入口 `inject = ['tools']`。兼有指令时可拆为独立的 `ctx.inject` 分支。下面是可挂载到插件的只读工具模块。

```ts
import type { Context } from 'cordis'
import { Schema } from '@chatluna/schema'
import { defineTool } from '@chatluna/tool'

export const name = 'chatluna-text-length'
export const Config = Schema.object({})
export const inject = ['tools']

export function apply(ctx: Context) {
  ctx.tools.define(defineTool({
    name: 'text_length',
    description: 'Count Unicode code points in the supplied text.',
    args: Schema.object({ text: Schema.string().required() }),
    traits: { effect: 'read' },
    run({ text }: { text: string }) {
      return { codePoints: Array.from(text).length }
    }
  }))
}
```

- 名称符合 `^[a-zA-Z0-9_-]{1,64}$`，同作用域不可重名。参数 Schema 必须能转换为 JSON Schema。注册绑定当前上下文，返回 disposer 可提前撤销。不要在全局注册时捕获首个会话的用户或凭证。
- `run(args, call)` 按需使用 `call.agent`、`call.actor`、`call.principal`、`call.signal`。区分位置和操作者。输入按 Schema 校验，返回可序列化且有限的结果。外部请求传取消信号，捕获可预期的业务失败，避免在输出和轨迹里写密钥。
- `traits.effect` 按实际能力选 `read`、`write`、`exec` 或 `owner`。共享可变资源时考虑 `parallel: false` 和按资源串行。默认权限名 `tool:<name>`，核对 `permission`、`traits.authority` 和宿主策略。模型决定调用不能代替授权。
- 工具不可见时查当前 agent 作用域的 `ctx.tools.list(owner)`、`ctx.tools.unavailable(owner)`、`filter` 和 `available` 规则、`traits.modes`、`deferred`、引擎限制与权限。`native`、`search`、`code` 模式的展现不同。分开测试注册、模型可见性、实际执行、拒绝、取消、卸载。参考 `tests/unit/tools.test.ts`、`tests/integration/tools-api.test.ts` 和 `tests/integration/tool-search-loop.test.ts`。不要只直接调用 run 就断言权限链生效。

## 主动请求模型

- `packages/core/core/src/index.ts` 提供 `chatluna` 服务，`@chatluna/ai-runtime` 提供 `ai`，另一个插件条目 `@chatluna/ai-runtime/ops` 在两者就绪后注册 `ctx.chatluna.ask/chat/extract/embed/draw/speak` 等方法。调用方按需注入 `chatluna`，检查实例插件树是否加载 ops。TS 可用 `import type {} from '@chatluna/ai-runtime'` 引入类型增强。
- 简单文本用 `const run = ctx.chatluna.ask({ prompt, model })`，然后 `const result = await run`，检查 `result.finish.kind`、`result.text` 及抛出的异常。多消息或结构化块用 `chat`，按 Schema 提取用 `extract`。`Run<T>` 可等待、可迭代、支持 `run.stream()` 和 `run.abort()`。关联当前调用的取消信号，完成后移除监听。用宿主模型地址及调用上下文，避免另开模型连接。参见 `packages/ai/runtime/src/ops` 和 `plugins/chat/chat-title/src/index.ts`。
- 模型提供商接入从 `plugins/provider/provider-mock`、`packages/provider/registry` 和 `packages/ai/runtime/src/service.ts` 对照 provider、模型注册、能力声明和注销。查清需求是提供新模型还是消费已有模型。

## 会话、上下文和设置

- `session.route` 描述送达目标，`session.conversation.key` 是会话键，agent 当前的 `session.id` 是历史会话标识。不要互换。`ctx.conversations.live(key)` 可能为空，`await ctx.conversations.current(key)` 只读已有会话。参考 `packages/conversations/core/src/service.ts`。
- 需要在对话中可追踪的上下文，用 `ctx.conversations.context.provide({ name, title, refresh, render })`。`render(turn)` 按 `turn.conversationKey`、`turn.input`、`turn.signal` 等返回文本或 undefined。`refresh: 'turn'` 每回合重算，`'invalidate'` 由同一插件调用 `await ctx.conversations.context.invalidate(key, name, reason)` 使缓存失效。查 `packages/conversations/core/src/context.ts`。
- 仅单次请求追加用 `agent/before-request` 的 `request.append(...)`。历史是冻结的，替换系统提示或工具定义用 `setSystem(value, cause)`、`setToolSchemas(value, cause)`，签名见 `packages/agent/core/src/hooks.ts`。后台任务轨迹按需先捕获 `ctx.conversations.anchor(key)`，有锚点再用 `ctx.conversations.record(anchor, info)`，按顺序 await `call/result/end`。记录不进入模型消息。
- 需要按会话覆盖的设置，注入 `routing`，增强 `@chatluna/routing` 的 `RuleValueMap`，以稳定的命名空间 `ctx.routing.define(ns, { schema, ui })`，再 `ctx.routing.get(session, ns)` 读解析值。参考 `plugins/chat/recall/src/index.ts`。测试多个群、机器人账号、规则继承、恢复默认和卸载。

## WebUI 页面

1. 普通配置优先用原生 Schema 表单。需要独立页面、交互动作或仪表盘时，参考 `plugins/schedule/schedule-webui` 的 `package.json`、`src/index.ts`、`src/types.ts`、`client/index.ts` 和页面。用同一包管理服务端与浏览器入口，公共数据契约保持对浏览器安全。
2. 服务端注入 `chatluna_webui`，按目录结构调用 `ctx.chatluna_webui.addEntry({ baseUrl: import.meta.url, source: '../client/index.ts', bundle: '../dist/client.js' })`。用 `state` 暴露数据，`action` 指定输入 Schema 并在服务端核实权限，按需用 `@chatluna/ui-server` 的 `requireActionLevel`。用 `refreshOn` 或 `refresh` 触发更新。区分可选服务不可用与空数据。
3. 客户端注册 `ctx.locale.register` 和 `ctx.slots.route`，按需使用 widget 等槽位与懒加载。提供 `client/locales/{zh,en}.yml`。优先用 `@chatluna/ui-kit`、SchemaForm、已有目录组件和 `@chatluna/ui-storage`。浏览器代码避免加载 Node 依赖。
4. 检查 `./client` 导出、`tsconfig.client.json`、`files` 的 client、dist 和实际引用资源。构建后从交付包测页面加载、未认证 / 普通用户 / 管理员、无权限副作用、保存后刷新、语言切换、重载及断开订阅。开发源码可加载不能证明生产 bundle 存在。
5. 版本差异：旧测试可能用 `ui.graph()`；56f0e4a 内部清单入口为异步 `await ui.manifest.graph()`（`packages/ui/server/src/manifest.ts`）。它是诊断/测试接口，不作为第三方插件的生产依赖。正式注册仍使用 `addEntry/state/action/refresh`，接口以安装版为准。不要因为测试夹具迁移而绕过真正的权限、加载与 HTTP 实测。
