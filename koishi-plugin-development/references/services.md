# 服务与依赖

来源：[服务与依赖](https://koishi.chat/zh-CN/guide/plugin/service.html)

服务（Service）是 Koishi 的依赖注入机制：应用是一个容器，`ctx.xxx` 是访问容器内服务的接口。服务用 TypeScript 的**声明合并**挂到 `Context` 上，所以 `ctx.database` 有完整类型提示。

## 1. 服务的三类

| 类型 | 例子 | 是否内置 |
| --- | --- | --- |
| Koishi 自带 | `ctx.model`、`ctx.i18n`、`ctx.middleware`、`ctx.http` | 有 ctx 就能用 |
| Koishi 定义、插件实现 | `ctx.database`、`ctx.assets`、`ctx.console`、`ctx.puppeteer`、`ctx.server` | 需要安装实现插件 + `inject` |
| 你自己的插件提供 | `ctx.counter` 等 | 需要自己写 `Service` 子类 |

实现特定服务的插件命名惯例是 `<服务名>-<实现>`，例如 `database-sqlite`、`assets-local`、`server-satori`。

## 2. 声明依赖：`inject`

**必需依赖**（数组写法）：

```ts
export const inject = ['database']

export function apply(ctx: Context) {
  // 能走到这里，说明 database 一定存在
  return ctx.database.get('user', {})
}
```

语义：

- 服务值变为 truthy 之前，插件**不会被加载**；
- 服务值一旦变化，插件**立即回滚**（不是停用），如果新值仍为 truthy 再**重新加载**；
- 因此插件内可以放心直接使用，不需要 `if (!ctx.database) return`。

**必需 + 可选**（对象写法）：

```ts
export const inject = {
  required: ['database'],
  optional: ['assets'],
}

export function apply(ctx: Context) {
  ctx.command('x').action(({ session }) => {
    if (ctx.assets) return ctx.assets.transform('...')
    return '当前不支持资源转存'
  })
}
```

- `optional` 中的服务**不会**让插件等待，也不会因它变化而回滚；
- 但类型上它可能为 `undefined`，**必须运行时判断**。

**部分功能依赖**：用 `ctx.inject()` 把一个子插件挂在服务上：

```ts
export function apply(ctx: Context) {
  ctx.inject(['console'], (ctx) => {
    ctx.console.addEntry({ dev: '...', prod: '...' })
  })
}

// 等价于
ctx.plugin({ using: ['console'], apply: (ctx) => { /* ... */ } })
```

> ⚠️ 回调里的 `ctx` 是**子上下文**，必须用它而不是外层 `ctx`。用错会导致服务热重载时副作用无法回收（内存泄漏、重复注册）。

## 3. 提供自定义服务

继承 `Service`，构造函数里 `super(ctx, '服务名')`：

```ts
import { Context, Service } from 'koishi'

declare module 'koishi' {
  interface Context {
    counter: Counter
  }
}

export class Counter extends Service {
  private values = new Map<string, number>()

  constructor(ctx: Context) {
    super(ctx, 'counter')
  }

  add(key: string, delta = 1) {
    this.values.set(key, (this.values.get(key) ?? 0) + delta)
    // this.ctx 指向调用方（访问方法的那个上下文）
    this.ctx.on('dispose', () => this.values.delete(key))
  }
}

export default Counter
```

要点：

- `Service` 子类**本身就是合法插件**，别人 `ctx.plugin(Counter)` 即可加载；
- `super(ctx, name, immediate?)`：`immediate = true` 表示不等待 `ready` 立即注册（默认 false，等 `ready` 后注册，保证服务可用时才可见）；
- 可选实现 `start()` / `stop()` / `fork()`：分别对应 `ready` / `dispose` / `fork` 时机；
- 插件提供服务的插件被卸载时，服务自动移除，依赖它的插件自动停用——不用手工处理。

### 服务方法里的 `this.ctx`

`this.ctx` **不是**构造时那个 ctx，而是**最近一次访问该服务的上下文**。这是处理「调用方副作用」的关键：

```ts
class Console extends Service {
  entries = new Set<string>()

  addEntry(file: string) {
    this.entries.add(file)
    this.triggerReload()
    // 谁调用 addEntry，就在谁的上下文上登记回收
    this.ctx.on('dispose', () => {
      this.entries.delete(file)
      this.triggerReload()
    })
  }
}
```

### 使用别人提供的服务

```ts
import {} from 'koishi-plugin-puppeteer' // 只为类型，编译后被删除

export const inject = ['puppeteer']

export function apply(ctx: Context) {
  ctx.puppeteer.render('...')
}
```

没写这行 `import {} from` 时，`ctx.puppeteer` 会报「属性不存在」。

## 4. `package.json` 里的服务声明

发布到插件市场时，建议声明，方便用户一次装齐依赖：

```json title=package.json
{
  "koishi": {
    "service": {
      "required": ["database"],
      "optional": ["assets", "console"],
      "implements": ["dialogue"]
    }
  }
}
```

- `required` / `optional`：依赖的服务
- `implements`：本插件提供的服务
- 这些字段**只影响展示与安装提示**，运行时行为由 `inject` 决定；`inject` 缺失则插件无法正常工作。

## 5. `peerDependencies` 怎么用

服务与 npm 包不是一回事：服务是一对多，包是一对一。判断规则：

| 情况 | 做法 |
| --- | --- |
| 只 import 类型（`import {} from`） | 放进 `devDependencies`，**不需要** `peerDependencies` |
| import 了运行时内容（如 `DataService` 基类） | 同时写 `peerDependencies` + `devDependencies` |
| 依赖永远必须存在（如 `koishi` 本身） | `peerDependencies` 必写 |

```json
{
  "peerDependencies": { "koishi": "^4.18.11" },
  "devDependencies": { "koishi": "^4.18.11" }
}
```

## 6. 常见错误

| 错误 | 后果 | 正确做法 |
| --- | --- | --- |
| 不写 `inject` 直接 `if (!ctx.database) return` | 数据库插件后加载/热重载时，你的功能永远不会启用 | 写 `inject` |
| 在 `apply` 顶层调用服务方法 | 服务可能尚未 ready | 放进 `ctx.on('ready')` 或事件回调 |
| `ctx.inject` 回调里用外层 `ctx` | 副作用泄漏 | 用参数 `ctx` |
| 自定义 Service 在构造函数里做重活 | 服务尚未 ready，报错难查 | 放 `start()` |
| 忘了 `import {} from '...'` 引入类型 | 类型提示缺失 | 补上类型导入 |
