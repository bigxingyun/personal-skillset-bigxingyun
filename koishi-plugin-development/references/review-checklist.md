# 插件审查清单

用于 review 一个已有的 Koishi 插件，或交付前自查。按优先级排序：**P0 会导致功能错误或内存泄漏，P1 影响可用性/可维护性，P2 是体验优化**。

## P0 · 正确性

- [ ] **副作用全部可回收**：`setInterval`/`setTimeout` 使用 `ctx.*`；`createServer`、文件监听、第三方 SDK 订阅有 `ctx.effect()` 或 `ctx.on('dispose')`
- [ ] **没有模块级可变状态**（`let cache = {}` 这种），否则热重载会读到脏数据、多实例会串味
- [ ] **依赖服务已 `inject`**，而不是 `if (!ctx.x) return`
- [ ] **`ctx.inject()` 回调里用的是参数 `ctx`**，不是外层 `ctx`
- [ ] **`ready` 之外没有依赖服务就绪的调用**（例如在 `apply` 顶层直接 `ctx.database.get(...)`）
- [ ] **数据模型扩展先于首次读写**，且 `declare module 'koishi' { interface Tables }` 与 `model.extend` 一致
- [ ] **用户/频道数据走观察者**：`userFields`/`channelFields` 声明 + 修改 `session.user`，而不是手写 get/set
- [ ] **异步中间件的 `next()` 前有 `await`/`return`**
- [ ] **未转义的用户输入不会被当作消息元素解析**

## P1 · 接口与配置

- [ ] 导出 `name`、`Config`（`interface` 与 `Schema` 同名）、按需导出 `usage`
- [ ] 所有配置项都有默认值或显式处理 `undefined`；`apply` 不修改 `config`
- [ ] 数值配置有 `min/max`，枚举用 `union`/`const`，分块用 `intersect`
- [ ] 敏感配置使用 `role('secret')`
- [ ] 指令名不与常用词/其他插件冲突，别名克制
- [ ] 指令有 `description`，复杂指令有 `usage`/`example`
- [ ] 需要权限的指令/选项声明了 `authority`
- [ ] 面向用户的文本全部走 i18n，指令文案在 `commands.<name>` 下
- [ ] `reusable` 与 `fork` 使用正确（多实例插件没有重复注册指令）
- [ ] 平台/群号没有硬编码在源码里（用过滤器或配置）

## P1 · 工程

- [ ] `package.json`：`name` 符合 `koishi-plugin-*`、`peerDependencies.koishi` 存在、`files` 包含构建产物
- [ ] `main`/`typings` 指向构建产物，而不是 `src`
- [ ] `tsc --noEmit` 通过（`strict` 开启）
- [ ] 有最小测试：至少覆盖一条指令/中间件的 `shouldReply` 与一个 `shouldNotReply`
- [ ] README 写明安装、配置项、用法

## P2 · 体验

- [ ] 长文本/多图消息使用 `sendQueued`，避免刷屏与顺序错乱
- [ ] 错误有友好提示，不把原始异常直接抛给用户
- [ ] 日志用 `ctx.logger('scope')` 而不是 `console.log`
- [ ] 耗时操作有超时/降级
- [ ] 插件在控制台的配置项有 description，且已 i18n

## 常见「看起来没问题」的坑

| 写法 | 问题 | 改法 |
| --- | --- | --- |
| `ctx.on('dispose', () => map.delete(k))` | 回调返回 `boolean`，严格模式下类型报错 | `() => { map.delete(k) }` |
| `ctx.emit(session, 'my-event', ...)` | 事件签名没声明 `this` 时类型报错 | `interface Events { 'my-event'(this: Session, ...): void }` |
| `ctx.command('x').action(({ session }) => session.text(...))` | `session` 类型可选 | `session?.text(...)` 或提前 `if (!session) return` |
| `session.user.foo` 但没 `userFields(['foo'])` | 字段未加载，值为 `undefined` | 声明所需字段 |
| 用 `server.close()` 放在 `dispose` 里但忘了 `ready` 保护 | 未监听就 close 报错 | `ready` 里置标记位，或在 dispose 里判断 |
| `import { h } from 'koishi'` 后写 JSX | 缺少 `jsxImportSource` | `tsconfig` 加 `"jsx": "react-jsx", "jsxImportSource": "@satorijs/element"` |
| 在 `koishi.yml` 写 `plugins: example:` 但包名是 `@me/koishi-plugin-example` | 解析不到 | 写 `@me/example` 或完整包名 |
