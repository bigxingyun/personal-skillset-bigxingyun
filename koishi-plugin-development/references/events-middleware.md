# 事件与中间件

来源：[事件系统](https://koishi.chat/zh-CN/guide/basic/events.html)、[中间件](https://koishi.chat/zh-CN/guide/basic/middleware.html)、[事件列表](https://koishi.chat/zh-CN/api/core/events.html)

## 1. 事件基础

```ts
ctx.on('message', (session) => {
  if (session.content === '天王盖地虎') session.send('宝塔镇河妖')
})
```

- `ctx.on(name, listener)` / `ctx.once` / `ctx.off`；`on` 返回 dispose 函数，**优先用返回值取消**。
- 所有监听器自动绑定当前上下文，插件卸载即移除。

```ts
const dispose = ctx.on('foo', (...args) => {
  dispose() // 只触发一次
})
```

### 命名规范

- 一律 kebab-case；
- 用 `/` 做命名空间，如 `dialogue/search`、`kook/message-btn-click`；
- 成对事件用 `before-xxx` / `xxx` 表示时序。

### 前置事件

```ts
ctx.before('dialogue/search', callback)
// 等价于 ctx.on('dialogue/before-search', callback, true)
```

`ctx.on(..., true)` 把回调插到队列**开头**（prepend）；`ctx.before` 的第三个参数是 `append`，语义相反。

## 2. 触发事件

| 方法 | 行为 |
| --- | --- |
| `ctx.emit(name, ...args)` | 同步触发所有回调 |
| `ctx.parallel(...)` | 异步并行，等待全部完成 |
| `ctx.bail(...)` | 依次触发，遇到非 `false/null/undefined` 返回值即返回该值 |
| `ctx.serial(...)` | `bail` 的异步版本 |

### 按上下文过滤

```ts
ctx.emit(session, 'custom-event', arg1, arg2)
```

传入会话后，只有能匹配该会话的上下文注册的回调才会执行（受过滤器影响）。

更一般地，可以传一个带 `Context.filter` 的对象：

```ts
const thisArg = { [Context.filter]: (ctx) => ctx.platform === 'discord' }
ctx.emit(thisArg, 'custom-event', ...)
```

### 自定义事件（类型）

```ts
declare module 'koishi' {
  interface Events {
    'myplugin/before-search'(query: string): void
    'myplugin/search'(query: string, result: string[]): void
    // 若需要用 ctx.emit(session, ...) 做会话过滤，签名要声明 this
    'myplugin/click'(this: Session, id: string): void
  }
}

ctx.emit('myplugin/search', query, result)
ctx.emit(session, 'myplugin/click', id)   // 只在本会话匹配的上下文中触发
```

> `ctx.emit(session, ...)` 的类型推导依赖事件签名里的 `this`。签名没写 `this` 时会报「Argument of type 'Session' is not assignable to parameter of type 'never'」，补上 `this: Session` 即可。

监听其他插件的事件时，需要先 `import {} from 'koishi-plugin-xxx'` 才能拿到类型。

## 3. 常用内置事件

### 会话事件（由适配器触发，参数为 `Session`）

`message`（即 `message-created`）、`message-updated`、`message-deleted`、`friend-request`、`guild-request`、`guild-added`、`guild-removed`、`guild-member-added`、`guild-member-removed`、`guild-member-updated`、`guild-role-created/updated/deleted`、`reaction-added/removed`、`login-added/removed/updated`。

```ts
ctx.on('friend-request', async (session) => {
  await session.bot.handleFriendRequest(session.messageId, true)
  await session.bot.sendPrivateMessage(session.userId, '很高兴认识你！')
})
```

### 内置生命周期 / 流程事件

| 事件 | 时机 | 参数 |
| --- | --- | --- |
| `ready` | 应用启动 | — |
| `dispose` | 插件卸载 | — |
| `fork` | 每次 `ctx.plugin()` | `(ctx, config)` |
| `before-attach-user` / `before-attach-channel` | 拉取用户/频道数据前 | `(session, fields)`，可 `fields.add()` |
| `attach-user` / `attach-channel` | 拉取完成后 | `(session)`，返回 truthy 可阻断后续 |
| `before-send` | 发送前 | `(session)`，改内容或返回 truthy 取消 |
| `command/before-execute` | 指令执行前 | `(argv)`，返回字符串即取消并作为输出 |
| `command` | 指令执行后 | `(argv)` |
| `middleware` | 全部中间件执行完 | `(session)` |
| `bot-status-updated` | 机器人状态变化 | `(bot)` |

```ts
ctx.on('bot-status-updated', (bot) => {
  if (bot.status === Status.ONLINE) bot.sendPrivateMessage(userId, '我上线了~')
})
```

## 4. 中间件

中间件专门处理**消息事件**，可以拦截、修改、短路消息流。

```ts
ctx.middleware((session, next) => {
  if (session.content === '天王盖地虎') {
    return '宝塔镇河妖'
  }
  return next() // 不满足条件时交给下游
})
```

与事件的区别：

1. `ctx.middleware()` 而非 `ctx.on()`；
2. 多一个 `next` 参数，不调用 `next()` 就**截断**了消息；
3. 可以直接返回要发送的内容。

> 不调用 `next()` 且没有返回值 = 吞掉消息，后续中间件和指令都不会执行。这是「静默拦截」的正确写法，但要确认是有意为之。

### 异步中间件

```ts
ctx.middleware(async (session, next) => {
  const user = await session.getUser(session.userId)
  if (user.authority === 0) return '抱歉，你没有权限访问机器人。'
  return next()
})
```

`next` 前必须 `await` 或 `return`，否则 Koishi 会抛运行时警告。

### 前置中间件

```ts
ctx.middleware(callback, true) // 第二个参数 true = prepend
```

前置中间件在所有普通中间件之前执行，相当于「事件 + 可拦截」。适合复读、全局计数等需要看到每条消息的场景。

### 临时中间件

```ts
ctx.middleware((session, next) => {
  if (session.content === 'hlep') {
    // 若本次消息未被下游截获，则执行这个回调（本次有效，之后自动清除）
    return next('你想说的是 help 吗？')
  }
  return next()
})
```

用途：低优先级应答、兜底提示。比手动注册/注销干净得多。

### 中间件的返回值

| 返回值 | 效果 |
| --- | --- |
| `string` / 元素 | 发送该内容，终止该消息流程 |
| `next()` | 交给下游 |
| `next(x)` | 下游都不处理时发送 `x` |
| 空（未调用 next） | 吞掉消息 |

## 5. 选择事件还是中间件

| 需求 | 选择 |
| --- | --- |
| 需要看到**每条**消息（统计、日志、复读） | 前置中间件或 `ctx.on('message')` |
| 命中后回复、不命中放行 | 中间件 |
| 非消息事件（入群、加好友、按钮） | `ctx.on` |
| 需要跨插件扩展点 | 自定义事件 |
| 定时/主动推送 | `ctx.setInterval` + `ctx.broadcast` / `bot.sendPrivateMessage` |
