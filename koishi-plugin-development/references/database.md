# 数据库与数据模型

来源：[数据库](https://koishi.chat/zh-CN/guide/database/)、[数据模型](https://koishi.chat/zh-CN/guide/database/model.html)、[查询](https://koishi.chat/zh-CN/guide/database/selection.html)、[内置数据结构](https://koishi.chat/zh-CN/api/database/built-in.html)

Koishi 用 minato 提供统一的 ORM 接口，SQLite / MySQL / PostgreSQL / MongoDB / 内存等驱动共享同一套 API。

**前置条件**：`ctx.database` 是外部服务，必须安装数据库插件（如 `@koishijs/plugin-database-sqlite`）并声明依赖：

```ts
export const inject = ['database']
```

## 1. 扩展数据表

```ts
import { Context } from 'koishi'

// ① 类型声明
declare module 'koishi' {
  interface Tables {
    schedule: Schedule
  }
}

export interface Schedule {
  id: number
  assignee: string
  time: Date
  interval: number
  command: string
  payload: object        // 任意结构化数据用 json 类型
}

// ② 模型扩展（必须在读写之前执行）
export function apply(ctx: Context) {
  ctx.model.extend('schedule', {
    id: 'unsigned',
    assignee: 'string',
    time: 'timestamp',
    interval: 'integer',
    command: 'text',
    payload: 'json',
  }, {
    primary: 'id',
    autoInc: true,
  })
}
```

### 字段类型

| 类型 | TS 类型 | 默认长度 | 默认值 |
| --- | --- | --- | --- |
| `integer` / `unsigned` | `number` | 4 | `0` |
| `float` / `double` | `number` | 固定 | `0` |
| `char` | `string` | 64 | `''` |
| `string` | `string` | 255 | `''` |
| `text` | `string` | 65535 | `''` |
| `date` / `time` / `timestamp` | `Date` | 固定 | `null` |
| `json` | `object` | 65535 | `null` |
| `list` | `string[]` | 65535 | `[]` |

需要更细的控制时传对象：

```ts
ctx.model.extend('user', {
  foo: { type: 'string', length: 65535, initial: 'bar', nullable: false },
})
```

### 表配置

```ts
ctx.model.extend('foo', {}, {
  primary: 'name',       // 主键，默认 'id'
  autoInc: true,          // 自增主键
  unique: ['bar', 'baz'], // 唯一键
  foreign: { uid: ['user', 'id'] }, // 外键（实验性）
})
```

### 扩展内置表

内置表：`user`、`binding`、`channel`。它们也可以加字段：

```ts
declare module 'koishi' {
  interface User {
    inventory: string[]
  }
}

ctx.model.extend('user', { inventory: 'list' })
```

内置字段参考：

- `user`：`id`、`name`、`authority`、`permissions`、`locales`、`createdAt`
- `channel`：`platform`、`id`、`assignee`、`permissions`、`locales`
- `binding`：`aid`、`platform`、`pid`

### 字段改名（legacy）

```ts
ctx.model.extend('user', {
  foo: { type: 'string', legacy: ['bar', 'baz'] },
})
```

启动时自动把 `bar`/`baz` 的数据迁移到 `foo`。**不要直接改名**——数据会留在旧列里。

### 整表迁移

```ts
ctx.model.migrate('qux', { flag: 'boolean' }, async (db) => {
  const data = await db.get('qux', {}, ['id', 'flag'])
  await db.upsert('qux2', data)
})
```

迁移完成后旧列会被删除；需要删表时补 `db.drop('qux')`。性能较差，优先在设计阶段定好结构。

## 2. 读写

```ts
// 查：按主键、主键数组、条件对象、查询表达式均可
await ctx.database.get('schedule', 1234)
await ctx.database.get('schedule', [1234, 5678])
await ctx.database.get('schedule', { assignee: ['a', 'b'] }, ['command', 'time'])
await ctx.database.get('schedule', { id: { $gt: 2, $lte: 5 } })

// 增：返回写入后（含默认值、自增 id）的完整行
const row = await ctx.database.create('schedule', { command: 'echo hi' })

// 改：条件 + 新值
await ctx.database.set('schedule', 1234, { assignee: 'telegram:123' })

// 改或插：需要每行带主键，只覆盖出现的字段
await ctx.database.upsert('schedule', [
  { id: 1, command: 'a' },
  { id: 2, command: 'b' },
])

// 删
await ctx.database.remove('schedule', [1234])
```

### 求值表达式（原子更新）

```ts
import { $ } from 'koishi'

// 余额 -100，且仅在余额 >= 100 时匹配
const result = await ctx.database.set(
  'user',
  { id, money: { $gte: 100 } },
  (row) => ({ money: $.sub(row.money, 100) }),
)
if (!result.matched) throw new Error('余额不足')
```

`set` / `upsert` / `remove` 返回 `WriteResult`：`matched`（匹配行数）、`inserted`（插入行数，仅 upsert）。

### 查询表达式

```ts
await ctx.database.get('schedule', (row) =>
  $.or(
    $.in(row.assignee, ['a', 'b']),
    $.and($.gt(row.id, 2), $.lte(row.id, 5)),
  ),
)
```

> 求值表达式会被**编译成 SQL**，不会把整表拉进内存，可以放心用。

常用算子：`$.eq/ne/gt/gte/lt/lte/in/nin/and/or/not`、`$.add/sub/multiply/divide`、`$.concat`、`$.if`、`$.count/sum/max/min`。

## 3. 复杂查询：`select()`

```ts
await ctx.database
  .select('foo')
  .where(row => $.gt(row.id, 5))
  .orderBy('id', 'desc')
  .limit(10)
  .offset(100)
  .project({
    a: row => $.add(row.id, 1),
    b: row => $.multiply(row.id, 2),
  })
  .execute()
```

聚合：

```ts
await ctx.database
  .select('foo')
  .where(row => $.gt(row.id, 5))
  .execute(row => $.count(row.id))   // 返回数字而不是数组
```

分组：

```ts
await ctx.database
  .select('foo')
  .groupBy('value', { sum: row => $.sum(row.id), count: row => $.count(row.id) })
  .having(row => $.gt($.count(row.id), 5))
  .execute()
```

连接查询（实验性）：

```ts
await ctx.database
  .join(['foo', 'bar'] as const, (foo, bar) => $.eq(foo.id, bar.id))
  .execute()
```

> `join` 的类型签名在小版本间有变化，数组参数可能被推断为 `string[]` 而非元组。遇到类型报错时补 `as const`，或退回 `select(...).where(...)` 两次查询在内存里拼装——联表通常是性能优化，不是必需。

## 4. 观察者：会话数据的最佳实践

Koishi 会为用户/频道数据自动做「读-改-写」合并与加锁，避免并发丢更新。

```ts
ctx.command('lottery')
  .userFields(['inventory'])            // 声明需要加载的字段
  .action(({ session }) => {
    session.user.inventory.push(item)    // 直接改，框架负责写回
    return `恭喜获得 ${item}！`
  })
```

- 未声明的字段不会加载、也无法修改；
- 中间件结束后统一写回；需要立刻落库用 `await session.user.$update()`；
- 动态字段可用 `session.observeUser(['x'])` / `observeChannel([...])`；
- 想让所有会话都带上某字段，监听 `before-attach-user` 并 `fields.add(...)`。

```ts
ctx.before('attach-user', (session, fields) => fields.add('msgCount'))

ctx.middleware((session, next) => {
  session.user.msgCount++
  return next()
})
```

> 不要在处理用户数据的中间件里手动 `database.get/set`：既慢又会丢并发更新。

## 5. 权限

- `session.user.authority` 是数值权限等级，指令用 `authority: n` 限制；
- `user.permissions` / `channel.permissions` 是字符串权限列表；
- `session.user.authority` 来自数据库，**必须先配置数据库**；否则所有用户视为默认权限。

## 6. 常见坑

| 问题 | 原因 |
| --- | --- |
| `Cannot read properties of undefined (reading 'get')` | 没写 `inject = ['database']` |
| 表字段查不到 / 报列不存在 | `model.extend` 执行晚于首次查询；应放在 `apply` 同步代码里 |
| 并发请求下计数错误 | 手动 get 后 set；改用求值表达式或观察者 |
| 唯一键冲突导致插件崩溃 | 没处理 `create` 抛错；用 `upsert` 或 try/catch |
| `session.user` 为 `undefined` | 没配置数据库，或没声明 `userFields` |
| 日期字段存成字符串 | 用的是 `string` 而不是 `timestamp` |
