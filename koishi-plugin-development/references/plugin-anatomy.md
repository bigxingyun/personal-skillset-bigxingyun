# 插件形态与模块化

来源：[认识插件](https://koishi.chat/zh-CN/guide/plugin/)、[工作区开发](https://koishi.chat/zh-CN/guide/develop/workspace.html)

## 1. 三种合法形态

一个插件必须是下列之一，加载插件等价于调用它：

```ts
// ① 函数
export function apply(ctx: Context, config: Config) {}

// ② 类（构造函数参数同上）
export default class Foo {
  constructor(ctx: Context, config: Foo.Config) {}
}

// ③ 对象
export const name = 'foo'
export const apply = (ctx: Context, config: Config) => {}
```

四种写法等价（可作为理解插件本质的锚点）：

```ts
ctx.middleware(callback)

ctx.plugin(ctx => ctx.middleware(callback))

ctx.plugin({ apply: ctx => ctx.middleware(callback) })

ctx.plugin(class { constructor(ctx) { ctx.middleware(callback) } })
```

框架并不关心你选哪种形态，只关心：**入口函数拿到的 `ctx` 是派生出来的子上下文**，插件所有副作用都挂在这个子上下文上。

## 2. 元属性（必须与入口函数同级导出）

| 属性 | 类型 | 作用 |
| --- | --- | --- |
| `name` | `string` | 插件名，显示在控制台插件关系图里；不影响运行时行为 |
| `Config` | `Schema<T>` | 配置构型，生成控制台表单与默认值。**必须与 `interface Config` 同名** |
| `usage` | `string` | 插件使用说明，展示在控制台插件详情页 |
| `inject` | `string[]` \| `{ required?, optional? }` | 服务依赖，见 `services.md` |
| `reusable` | `boolean` | 允许同一插件被多次加载（多实例），见 `lifecycle.md` |
| `filter` | `boolean` | 设为 `false` 表示插件与会话无关，隐藏控制台的过滤器设置 |
| `apply`（对象形态） | 函数 | 入口 |

函数/类形态的插件名默认取函数名/类名；对象形态用 `name`。**具名是好习惯**，否则控制台里会显示匿名插件。

类形态推荐用 `namespace` 挂载元属性：

```ts
class Foo {
  static reusable = true
  static inject = ['database']
  constructor(ctx: Context, config: Foo.Config) {}
}

namespace Foo {
  export interface Config { foo: string }
  export const Config: Schema<Config> = Schema.object({ foo: Schema.string() })
}

export default Foo
```

## 3. 模块导出规则（决定能否被 `koishi.yml` 加载）

一个模块要被当成插件加载，必须满足二者之一：

- **默认导出**是一个插件；
- **导出整体**（namespace export）是一个插件。

优先级：**默认导出 > 导出整体**。只要存在默认导出，Koishi 就不会看整体导出——这点在「同时有 default 和具名 apply」时最容易踩坑。

惯例：

- 函数插件 → 具名导出 `apply`（`export * as foo` 整体就是一个插件）
- 类插件 → 默认导出类

配置文件里的路径解析规则：

```yaml
plugins:
  console:            # → @koishijs/plugin-console，再退到 koishi-plugin-console
  dialogue:           # → @koishijs/plugin-dialogue，再退到 koishi-plugin-dialogue
    prefix: '#'
```

- `foo` → 依次尝试 `@koishijs/plugin-foo`、`koishi-plugin-foo`
- `@bar/baz` → 尝试 `@bar/koishi-plugin-baz`
- 前缀 `~` 表示不启用；后缀 `:别名` 表示同一个插件的多组配置（`~dialogue:2`）

等价于：

```ts
app.plugin(require('@koishijs/plugin-console').default)   // 默认导出
app.plugin(require('koishi-plugin-dialogue'), { prefix: '#' }) // 整体导出
```

## 4. 嵌套插件：拆分的正确姿势

```ts
// index.ts —— 只做入口
import * as core from './core'
import * as admin from './admin'

export const name = 'example'
export const Config = Schema.object({})

export function apply(ctx: Context, config: Config) {
  ctx.plugin(core)
  ctx.plugin(admin)
}
```

好处：

- 每个子插件**独立热重载**，改 `admin` 不会重启 `core`；
- 子插件可以有独立配置与独立服务依赖；
- 大型插件（如 console、dialogue）普遍用这种结构。

不要为了「少写文件」把上千行塞进一个 `apply`——后续维护和热重载体验都会崩。

## 5. 状态放哪里

| 状态类型 | 放哪里 | 说明 |
| --- | --- | --- |
| 单实例插件的缓存 | `apply` 内的闭包变量 / 类字段 | 插件卸载即弃，天然安全 |
| 需要跨多次 `ctx.plugin()` 共享 | 外层插件 + `ctx.on('fork')` | 见 `lifecycle.md` |
| 需要持久化 | 数据库（`ctx.model` + `ctx.database`） | 见 `database.md` |
| 需要给其他插件用 | `Service` | 见 `services.md` |

**禁止**模块级 `let cache = {}`：热重载时不会清空，第二次加载会读到上一次的脏数据；多实例场景下还会互相串味。

## 6. 文件布局建议

```text
koishi-plugin-example/
├── src/
│   ├── index.ts          # 入口：元属性 + apply
│   ├── config.ts         # 可选：Config 较大时单独拆出
│   ├── locales/
│   │   ├── zh-CN.yml
│   │   └── en-US.yml
│   └── utils.ts          # 纯函数，无副作用
├── client/               # 可选：控制台前端扩展
│   └── index.ts
├── tests/
│   └── index.spec.ts
├── package.json
├── tsconfig.json
└── readme.md
```

- `src/` 编译到 `lib/`（后端），`client/` 编译到 `dist/`（前端）。
- 纯工具函数不要 import `koishi` 的 `Context`，保持可测试性。

## 7. 自检清单

- [ ] 有 `name`，且有与 `interface Config` 同名的 `Schema`
- [ ] 没有默认导出和整体导出混用导致的加载歧义
- [ ] 子插件通过 `ctx.plugin()` 加载，而不是直接调用其 `apply`
- [ ] 没有模块级可变状态
- [ ] `config` 在 `apply` 内只读，不反向修改
