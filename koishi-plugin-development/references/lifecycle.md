# 生命周期与副作用回收

来源：[生命周期](https://koishi.chat/zh-CN/guide/plugin/lifecycle.html)、[可逆的插件系统](https://koishi.chat/zh-CN/cookbook/design/disposable.html)、[Timer API](https://koishi.chat/zh-CN/api/service/timer.html)

Koishi 的目标是**路径无关**：任意次加载/卸载插件后，行为只与最终启用的插件有关。所以每个插件都必须可逆——加载时产生的一切副作用，卸载时都要能收回。

## 1. `ready`：异步初始化

应用启动完成后触发。若插件在应用已启动后才被加载，`ready` 会立即触发。

```ts
export function apply(ctx: Context) {
  ctx.on('ready', async () => {
    const config = await readFile(configFile, 'utf8') // 异步初始化放这里
    ctx.logger('example').info('配置已加载')
  })
}
```

**该放进 `ready` 的东西**：

- 文件读写、网络请求等异步操作；
- 需要等其他插件就绪后才能做的事（不过更好的方案是 `inject`）；
- 启动日志、版本检查、定时任务首跑。

**不该放进 `ready` 的**：注册指令、注册监听器——这些同步注册，且应尽早生效。

## 2. `dispose`：清理副作用

插件被停用/卸载/热重载时触发。**只用于清理，不要用于持久化**：进程被强杀时 `dispose` 不会执行。

```ts
import { createServer } from 'http'

export function apply(ctx: Context) {
  const server = createServer()

  ctx.on('ready', () => {
    server.listen(1234)
  })
  ctx.on('dispose', () => {
    server.close()
  })
}
```

### 更推荐：`ctx.effect()`

`ctx.effect()` 把「申请资源」和「释放资源」写在一起，且自动绑定当前上下文：

```ts
export function apply(ctx: Context) {
  const server = ctx.effect(() => {
    const server = createServer().listen(1234)
    return () => server.close()
  })
}
```

回调返回 disposer；插件卸载时自动调用。适合：HTTP 服务、文件监听、WebSocket 连接、第三方 SDK 的事件订阅、数据库连接池。

### 哪些副作用会被自动回收

| 写法 | 自动回收 |
| --- | --- |
| `ctx.on/once/before`、`ctx.middleware`、`ctx.command` | ✅ |
| `ctx.setTimeout/setInterval/throttle/debounce` | ✅ |
| `ctx.model.extend`、`ctx.i18n.define`、`ctx.component` | ✅ |
| `ctx.plugin(...)` 加载的子插件 | ✅ |
| `ctx.effect()` 返回的资源 | ✅ |
| 模块级 `setInterval`、`process.on`、第三方库订阅 | ❌ 必须手写清理 |

> 细节：`ctx.on('dispose', cb)` 的回调类型是 `() => void | Promise<void>`，**不能返回值**。写 `() => count.delete(k)` 会因返回 `boolean` 而类型报错，请用花括号包成语句。

## 3. `reusable` 与 `fork`

### 默认不可重用

```ts
ctx.plugin(callback)
ctx.plugin(callback) // 第二次不会执行 apply
```

`ctx.plugin()` 会检查插件是否已加载，是则直接返回之前的 `Fork` 对象。这是刻意设计：插件通常占用指令名、服务等全局资源，重复加载会冲突。

### 声明可重用

```ts
export const name = 'reply'
export const reusable = true

export function apply(ctx: Context, config: Config) {
  ctx.middleware((session, next) => {
    if (session.content === config.input) return config.output
    return next()
  })
}
```

```ts
ctx.plugin(reply, { input: '天王盖地虎', output: '宝塔镇河妖' })
ctx.plugin(reply, { input: '宫廷玉液酒', output: '一百八一杯' })
```

类插件用静态属性：`static reusable = true`。

### `fork`：共享状态的多实例

`reusable = true` 的插件，`apply` 会被执行多次。如果既要多实例、又要共享一份状态（计数、连接池、缓存），就把**共享部分留在外层**，把**实例部分放进 `fork`**：

```ts
export const name = 'count'

export function apply(ctx: Context) {
  let count = 0 // 外层只执行一次

  ctx.command('count').action(() => `本插件已被加载 ${count} 次`)

  ctx.on('fork', (innerCtx) => {
    count += 1
    innerCtx.on('dispose', () => { count -= 1 })
  })
}
```

`fork` 事件把插件切成两个作用域：

- 外层 = 不可重用部分（只执行一次）
- 内层 = 可重用部分（每次 `ctx.plugin()` 都执行）

`reusable: true` 本质上就是「把整个 `apply` 写进 `fork`」的语法糖：

```ts
ctx.plugin({ reusable: true, apply: (ctx) => ctx.middleware(callback) })
// 等价于
ctx.plugin((ctx) => { ctx.on('fork', (ctx) => ctx.middleware(callback)) })
```

### 嵌套时的坑

- **不可重用插件里嵌套可重用插件** → 内层也只会执行一次。若要让内层多实例，外层必须显式使用 `fork` 事件。
- **可重用插件里嵌套不可重用插件** → 安全，常用：指令注册、服务注册放在内层不可重用子插件里，避免重复注册。

```ts
// internal.ts —— 不可重用的部分
export function apply(ctx: Context) {
  ctx.command('foo').action(callback)
}

// index.ts —— 可重用的部分
export const reusable = true
export function apply(ctx: Context, config: Config) {
  ctx.plugin(internal)     // 只执行一次
  ctx.middleware(callback) // 每次加载都执行
}
```

## 4. 停用与删除

```ts
const fork = ctx.plugin(plugin)
fork.dispose()              // 停用这一次加载
ctx.registry.delete(plugin) // 移除该插件的全部副作用（含所有 fork）
```

在控制台里「停用插件」等价于 `fork.dispose()`。所以你的插件必须在被停用后**不留痕迹**：没有残留的定时器、没有指向已卸载上下文的回调。

## 5. 计时器与节流

```ts
ctx.setTimeout(() => { /* ... */ }, 1000)        // 返回取消函数，插件卸载自动取消
ctx.setInterval(() => { /* ... */ }, 60_000)
await ctx.sleep(500)                             // 插件被停用会抛错，适合可中断的等待

const save = ctx.debounce(() => persist(), 500)  // 防抖
const render = ctx.throttle(() => redraw(), 100) // 节流
save.dispose()                                   // throttle/debounce 返回函数带 dispose
```

不要用裸 `setInterval`：它会在热重载后不断累积。

## 6. 上下文派生与作用域

```ts
ctx.extend({ /* 覆盖 meta */ })   // 以当前上下文为原型派生新上下文
ctx.intersect(session => ...)      // 带过滤条件的子上下文，见 filter
ctx.plugin(child)                  // 子插件挂在自己的子上下文上
```

插件里拿到的 `ctx` 已经是派生的子上下文。**不要把它存到模块变量里**供之后使用——插件卸载后它就没有意义了，继续调用会抛 `cannot create effect on inactive context` 一类错误。

## 7. 自检清单

- [ ] 所有 `setTimeout/setInterval` 都走 `ctx.*`
- [ ] 所有外部资源都在 `ctx.effect()` 或 `ctx.on('dispose')` 里释放
- [ ] 多实例插件没有共享可变状态，或已用 `fork` 管理
- [ ] 插件被停用再启用后，指令数量、监听器数量不增加
- [ ] 异步回调里使用 `ctx` 前，确认上下文仍有效（必要时提前判断或捕获异常）
