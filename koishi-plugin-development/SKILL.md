---
name: koishi-plugin-development
description: 编写、修改、审查或发布 Koishi（koishi.js v4）机器人插件时使用。覆盖插件骨架与元属性（name/Config/inject/reusable）、Schema 配置与控制台表单、指令与参数选项、事件与中间件、消息元素、服务依赖与自定义 Service、ctx.model 数据模型与数据库读写、i18n 本地化、热重载与副作用回收、mock 测试、工作区构建与 npm 发布。触发词：Koishi 插件、koishi-plugin-*、koishi.yml、ctx.command、Schema.object、ctx.model、ctx.middleware、Koishi bot plugin。
---

# Koishi 插件开发

依据 Koishi v4.18 官方开发指南（[koishi.chat/zh-CN/guide](https://koishi.chat/zh-CN/guide/)）与官方脚手架 `@koishijs/scripts` 整理。
本文件是**决策入口 + 硬规则**；深水区细节在 `references/`，按需阅读，不要一次全读。

## 心智模型（先建立这三条，后面全是推论）

1. **插件是一个函数**：`apply(ctx, config)`。`ctx.plugin()` 会从父上下文派生一个新的子上下文，插件里的一切都挂在它上面。
2. **上下文是副作用容器**：`ctx.command()`、`ctx.on()`、`ctx.middleware()`、`ctx.setInterval()`、`ctx.model.extend()`、`ctx.plugin()` 都是「可逆」的——插件卸载或热重载时自动回收。这就是 Koishi 能热重载的原因。
3. **凡是绕过 ctx 的副作用，都必须自己收尾**：`createServer()`、第三方 SDK 订阅、`setInterval`、文件监听……写在插件里就要 `ctx.on('dispose', () => cleanup())`（更推荐 `ctx.effect()`）。

推论：**不要在插件里用模块级可变状态、全局事件总线、裸 `setTimeout`**。它们不会随插件卸载而清理，热重载后会翻倍。

## 任务分流

| 任务 | 读 |
| --- | --- |
| 从零写插件、决定函数式/类式/Service、模块拆分 | `references/plugin-anatomy.md` |
| 设计配置项、控制台表单、默认值、条件配置 | `references/config-schema.md` |
| `ready`/`dispose`/`fork`、热重载、共享状态、定时器 | `references/lifecycle.md` |
| 依赖 `database`/`console`/`assets`，或对外提供 API | `references/services.md` |
| 指令、参数、选项、别名、权限 | `references/commands.md` |
| 监听消息/平台事件、中间件、自定义事件 | `references/events-middleware.md` |
| 发图片、@某人、引用、按钮、模板字符串 | `references/elements.md` |
| 建表、扩展现有表、增删改查、分页聚合 | `references/database.md` |
| 多语言文本、指令本地化 | `references/i18n.md` |
| 搭环境、构建、测试、发 npm、上架插件市场 | `references/delivery.md` |
| 审查现成插件、交付前自查 | `references/review-checklist.md` |

## 最小可用插件

```ts
import { Context, Schema } from 'koishi'

export const name = 'example'
// 需要数据库等服务时再加：export const inject = ['database']（见 services.md）

export interface Config {
  prefix: string
  limit: number
}

export const Config: Schema<Config> = Schema.object({
  prefix: Schema.string().default('#').description('指令前缀'),
  limit: Schema.natural().default(10).description('单次最多返回条数'),
})

export function apply(ctx: Context, config: Config) {
  ctx.command('example <text:text>', '示例指令')
    .action(({ session }, text) => session?.text('.echo', [text]))
}
```

**形态怎么选**

| 场景 | 写法 |
| --- | --- |
| 绝大多数功能插件 | 函数插件：`export function apply(ctx, config)` + 具名导出 `name`/`Config` |
| 需要 `this`、内部状态、多个方法 | 类插件：`export default class Foo { constructor(ctx, config) {} }` + `namespace Foo { export const Config }` |
| 要给别人提供 API | 继承 `Service`（`super(ctx, 'name')`），见 `references/services.md` |
| 一个仓库多个子功能 | 入口插件里 `ctx.plugin(SubA); ctx.plugin(SubB)`，子模块独立热重载 |

## 十条硬规则

1. **配置必须 Schema 化**：同时导出 `interface Config` 和 `const Config: Schema<Config>`。默认值写在 Schema 里，不要在 `apply` 里写 `config.x ?? 1`。
2. **依赖服务必须 `inject`**：`export const inject = ['database']` 或 `{ required: [...], optional: [...] }`。不要写 `if (!ctx.database) return`。
3. **部分功能依赖用 `ctx.inject()` 包成子插件**，并注意回调里要使用**参数上的 `ctx`**，不是外层 `ctx`（否则热重载泄漏）。
4. **异步初始化放 `ctx.on('ready', ...)`**：读文件、拉远程配置、开端口、预热缓存。
5. **外部资源必须显式回收**：`ctx.on('dispose', ...)` 或 `ctx.effect(() => () => cleanup())`。`dispose` 只用于清理，**不要**把数据持久化押在它上面。
6. **文本走 i18n**：`session.text('key')`；指令描述写在 `locales` 的 `commands.<name>.*`（`.yml` 或 `.ts` 均可，见 i18n.md）；指令内的局部 key 用 `.key`。
7. **数据模型先扩展再使用**：`ctx.model.extend()` 必须在第一次读写之前完成，并同步 `declare module 'koishi' { interface Tables { ... } }`。
8. **用户/频道数据用观察者**：`cmd.userFields(['x'])` + 直接改 `session.user.x`，不要手写 `database.get/set`（性能与并发安全）。
9. **不硬编码平台/群号**：用过滤器 `ctx.platform('discord').user('123')`，或让用户在配置里用 `$filter` / 控制台设置。
10. **发布规范**：包名 `koishi-plugin-<name>`，`peerDependencies.koishi` 必填，不能 `"private": true`，`files` 要包含产物目录。

## 开发闭环

```text
0 需求澄清 → 1 选形态/复制模板 → 2 写实现 → 3 tsc --noEmit → 4 mock 测试 → 5 控制台热重载联调 → 6 bump + pub
```

- 模板：`assets/plugin-template/`（独立 npm 包），复制后替换 `{{name}}`/`{{description}}` 占位符。
- 类型检查：`npx tsc --noEmit -p tsconfig.json`
- 测试：`@koishijs/plugin-mock` + `@koishijs/plugin-database-memory`，见 `references/delivery.md`
- 构建/发布命令随工作区（`@koishijs/scripts`）而异，见 `references/delivery.md`

## 常见故障速查

| 现象 | 最可能的原因 | 修复 |
| --- | --- | --- |
| 控制台里配置项不显示 / 值为 `undefined` | 没有导出同名 `Config` Schema | 补 `export const Config = Schema.object({...})` |
| 启动即 `Cannot read properties of undefined (reading 'get')` | 用了 `ctx.database` 却没声明 `inject` | `export const inject = ['database']` |
| 插件加载了但指令无效 | 未安装数据库/权限不足/被过滤器挡住/指令名冲突 | 看控制台「插件配置」与日志；`ctx.on('ready')` 里打日志 |
| 热重载后指令重复、监听器翻倍 | 副作用写在 `ctx` 之外，或用模块级变量注册 | 全部改成 `ctx.*`；外部资源加 `dispose` |
| `ctx.xxx is not a function/undefined` | 服务插件未安装或未 inject | 声明依赖 + 安装对应插件 |
| 插件在市场中显示「开发中」或搜不到 | `package.json` 的 `koishi.preview`/`hidden` 或名称不合规 | 检查 `references/delivery.md` 的准入清单 |
| 修改代码没生效 | 未以开发模式运行（无 HMR / 无 esbuild-register） | `npm run dev`，或检查 `@koishijs/plugin-hmr` 的 `root` |
| 指令参数全是字符串 | 没声明 `:number`/`:text` 等类型域 | `ctx.command('x <n:number>')` |
| 消息里的 `<` `&` 被吞/报错 | 用户输入未转义就被当成元素解析 | `h.escape()` / 使用 `h()` 构造 |

## 参考文件索引

- `references/plugin-anatomy.md` — 三种插件形态、元属性、导出与加载规则、嵌套与热重载
- `references/config-schema.md` — Schema 全量类型、链式方法、`intersect`/`union`/`computed`、i18n
- `references/lifecycle.md` — `ready`/`dispose`/`fork`、`reusable`、`ctx.effect`、计时器、作用域
- `references/services.md` — `inject`/`ctx.inject`、自定义 `Service`、声明合并、`package.json` 声明
- `references/commands.md` — 指令声明、参数类型、选项、别名、帮助、子指令、`Argv`
- `references/events-middleware.md` — 事件命名与触发方式、中间件与 `next`、自定义事件
- `references/elements.md` — `h()` 与 JSX、标准元素表、转义/解析/选择
- `references/database.md` — 数据类型、`extend`/`migrate`、CRUD、查询表达式、观察者
- `references/i18n.md` — 翻译文件、回退规则、指令与配置本地化
- `references/delivery.md` — 环境、工作区脚本、mock 测试、发布与准入条件
- `references/review-checklist.md` — 审查清单（P0/P1/P2）与「看起来没问题」的坑

## 本 skill 的验证基线

- 文档依据：Koishi v4.18.11 官方开发指南（2025 年主线文档）
- `assets/plugin-template/` 已用 `koishi@4.18.11` + TypeScript 5.9 `strict` 编译通过，并在 `@koishijs/plugin-mock` 下跑通「指令回复 / 无匹配不回复」
- 文档中的 API 均已对照 `node_modules` 中的 `.d.ts` 核对（如 `ctx.effect`、`Schema.computed`、`session.suggest` 的必填 `suffix`）
