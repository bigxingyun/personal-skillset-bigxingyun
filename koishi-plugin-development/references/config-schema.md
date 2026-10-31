# 配置构型（Schema）

来源：[配置构型](https://koishi.chat/zh-CN/guide/plugin/schema.html)、[Schema API](https://koishi.chat/zh-CN/api/utils/schema.html)、[Schema 演练场](https://koishi.chat/zh-CN/schema/)

Koishi 内置 schemastery（`Schema`）。它做三件事：**校验**、**填默认值**、**在控制台生成表单**。插件只要导出同名 `Config`，控制台「插件配置」页就会自动出现可交互表单，用户不需要手改 YAML。

## 1. 基本写法

```ts
import { Context, Schema } from 'koishi'

export interface Config {
  foo: string
  bar?: number
}

export const Config: Schema<Config> = Schema.object({
  foo: Schema.string().required(),
  bar: Schema.number().default(1),
})
```

- `foo` 必填：用户不填，插件启动时报错。
- `bar` 可省略：省略时在 `apply` 里就是默认值 `1`，**不需要**再写 `config.bar ?? 1`。

## 2. 类型工厂

| 工厂 | 结果 | 备注 |
| --- | --- | --- |
| `Schema.any()` | 任意值 | |
| `Schema.never()` | 只能为空 | 常用于「禁用型」分支 |
| `Schema.const(v)` | 常量 | 配合 `union` 做枚举 |
| `Schema.string()` | 字符串 | |
| `Schema.number()` | 数值 | |
| `Schema.boolean()` | 布尔 | |
| `Schema.natural()` | 非负整数 | 也支持 `.min/.max` |
| `Schema.percent()` | 0–1 的数值 | 控制台以百分比显示 |
| `Schema.is(RegExp)` | 某个类的实例 | |
| `Schema.array(inner)` | 数组 | |
| `Schema.dict(inner)` | 键值对 | |
| `Schema.tuple([...])` | 定长元组 | |
| `Schema.object({...})` | 对象 | 最常用 |
| `Schema.union([...])` | 联合类型 | 枚举、多态配置 |
| `Schema.intersect([...])` | 交集类型 | **分组显示**，配置页分块 |
| `Schema.transform(inner, fn)` | 校验后转换 | 兼容旧配置的利器 |

简写：`String` → `Schema.string()`，`Number` → `Schema.number()`，`Boolean` → `Schema.boolean()`，`Date` → `Schema.is(Date)`，字面量 `1` → `Schema.const(1)`。

```ts
Schema.array(String)      // = Schema.array(Schema.string())
Schema.union([1, 2])      // = Schema.union([Schema.const(1), Schema.const(2)])
```

## 3. 链式方法

```ts
Schema.number()
  .min(0).max(100).step(1)     // 取值范围 / 步长
  .default(50)                  // 默认值
  .role('slider')               // 控制台控件：'slider'
  .description('这是一个整数')   // 表单里的说明文字
  .required()                   // 不可为空（与 default 互斥！）
  .hidden()                     // 不在表单中显示
```

- `default` 与 `required` **互斥**，同时写会抛错。
- `description` 会直接显示给用户；**面向用户的说明应该走 i18n**（见 `i18n.md` 的 `_config`），而不是硬编码。

## 4. 高级组合

### 枚举

```ts
Schema.union(['red', 'blue'] as const)
// 或带描述
Schema.union([
  Schema.const('red').description('红色'),
  Schema.const('blue').description('蓝色'),
])
```

### 分组（intersect）

```ts
Schema.intersect([
  Schema.object({
    enabled: Schema.boolean().default(true),
  }).description('基础设置'),
  Schema.object({
    interval: Schema.natural().default(60),
  }).description('进阶设置'),
])
```

控制台会渲染成两个折叠区块——配置项一多就该用。

### 联动 / 条件显示

用 `union` + `const` 做判别式配置：

```ts
Schema.intersect([
  Schema.object({
    type: Schema.union(['local', 'remote'] as const).default('local'),
  }),
  Schema.union([
    Schema.object({
      type: Schema.const('local').required(),
      path: Schema.string().required(),
    }),
    Schema.object({
      type: Schema.const('remote').required(),
      url: Schema.string().required(),
    }),
  ]),
])
```

### 前后端共用的条件值

`Schema.computed()` 让配置项在运行时按会话取值（过滤器能力）：

```ts
import { Computed } from 'koishi'

export interface Config {
  prefix: Computed<string>
}

export const Config: Schema<Config> = Schema.object({
  prefix: Schema.computed(Schema.string()).default('#'),
})

export function apply(ctx: Context, config: Config) {
  ctx.command('x').action(({ session }) => {
    const prefix = session.resolve(config.prefix)
    return `${prefix} ok`
  })
}
```

注意：`Computed` 的读法只有 `session.resolve()`，直接读 `config.prefix` 拿到的是函数或表达式对象。

## 5. 兼容旧配置

用户升级插件后旧字段不能直接删，否则他们的配置会静默丢失：

```ts
Schema.transform(Schema.any(), (value) => {
  if (typeof value === 'string') return { text: value }  // 旧格式
  return value
})
```

或者在 `apply` 开头做一次迁移并写回（配合 `ctx.logger` 提示）。数据表层面的字段迁移见 `database.md` 的 `legacy`/`migrate`。

## 6. 配置对象里不要放什么

- **不要放函数**：无法序列化，控制台存不下来。
- **不要放 `Date`/`Buffer`**：用时间戳/字符串表示。
- **不要在 `apply` 里改 `config`**：配置对象是所有实例共享的，改它等于偷偷改别人的状态。
- **不要依赖配置对象的引用相等**：热重载后会拿到新对象。

## 7. 自检清单

- [ ] `interface Config` 与 `const Config: Schema` 同名导出
- [ ] 每个可选项都有 `.default()`，或代码里显式处理 `undefined`
- [ ] 数值项有 `.min/.max` 约束，避免用户填出灾难值
- [ ] 敏感项（token、密码）用 `Schema.string().role('secret')`
- [ ] 配置项描述已进入 `locales/*.yml` 的 `_config`
