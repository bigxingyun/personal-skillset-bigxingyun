# 指令开发

来源：[指令开发](https://koishi.chat/zh-CN/guide/basic/command.html)、[Command API](https://koishi.chat/zh-CN/api/core/command.html)

指令是 Koishi 机器人的主要交互方式。`ctx.command()` 注册指令，`.action()` 定义触发逻辑。

## 1. 最小指令

```ts
ctx.command('echo <message>')
  .action((_, message) => message)
```

- 第一个参数 `_` 是 `Argv` 对象（包含 `session`、`options`、`args`）；
- 从第二个参数开始，依次是解析后的参数；
- 返回字符串 → 自动回复；返回 `void` → 不回复（自己 `session.send()`）。

## 2. 参数声明

```ts
ctx.command('test <arg1> [arg2] [arg3]')
  .action((_, arg1, arg2, arg3) => { /* ... */ })
```

- `<x>` 必填，`[x]` 可选；缺省时为 `undefined`（默认都是 `string`）。
- 变长：`<arg1> [...rest]` → `rest` 是数组。
- 贪婪文本：`<message:text>` → 把剩余全部内容当作一个参数（含空格）。
  - 文本参数优先级很高，选项应写在它前面，或用引号包裹。
- 参数名与描述：`ctx.command('echo <message:text> 输出收到的信息')`，描述写在声明末尾。

### 内置参数类型

| 类型 | 结果 | 说明 |
| --- | --- | --- |
| `string` | `string` | 默认 |
| `number` | `number` | 数值 |
| `bigint` | `bigint` | 大整数 |
| `integer` | `number` | 整数 |
| `posint` | `number` | 正整数 |
| `natural` | `number` | 非负整数 |
| `text` | `string` | 贪婪匹配 |
| `user` | `string` | 用户，格式 `{platform}:{id}`；可用 at 元素或 `@{platform}:{id}` |
| `channel` | `string` | 频道，格式 `{platform}:{id}`；可用 sharp 元素或 `#{platform}:{id}` |
| `date` | `Date` | 日期 |
| `image` | `Dict` | 图片 |

用法：`ctx.command('ban <target:user> <days:natural>')`。

类型校验失败时，Koishi 会自动回复「参数 xxx 输入无效，请提供一个……」，无需自己处理。

## 3. 选项

```ts
ctx.command('test')
  .option('alpha', '-a')          // 布尔开关
  .option('beta', '-b [beta]')    // 可选带值
  .option('gamma', '-c <gamma>')  // 必需带值
  .action(({ options }) => JSON.stringify(options))
```

行为：

- 支持 `-adb`（短选项合并）、`--foo-bar`（自动转驼峰 `fooBar`）、`--no-xyz`（→ `false`）；
- 值自动转换：无值 → `true`，数字 → `number`，其余 → `string`；
- 未注册的选项也会被识别。

### 默认值 / 重载 / 类型

```ts
.option('alpha', '-a', { fallback: 100 })                 // 未使用时的默认值
.option('writer', '-w <id>')
.option('writer', '--anonymous', { value: 0 })            // 同名的重载值
.option('beta', '-b <value>', { type: /^ba+r$/ })          // 正则校验
.option('count', '-n <value:number>')                      // 选项也能用类型域
.option('secret', '-s', { hidden: true })                  // 帮助里隐藏
.option('admin', '-A', { authority: 4 })                   // 选项级权限
```

## 4. 别名

```ts
ctx.command('echo <message>').alias('say')
ctx.command('market <area> <item>').alias('市场', { args: ['China'] })
```

> 别名越少越好。多个插件注册同一别名时，后加载的插件会直接加载失败。

## 5. 帮助信息

需要安装 `@koishijs/plugin-help`。三种补充方式：

```ts
ctx.command('echo <message:text>', '输出收到的信息')       // 描述
  .usage('注意：参数请写在最前面！')                        // 用法
  .example('echo -t 300 Hello World  五分钟后发送')        // 示例（可多次）
```

隐藏：

```ts
ctx.command('bar 一条看不见的指令', { hidden: true })
  .option('foo', '<text> 一个看不见的选项', { hidden: true })
```

多语言场景下，这些文本应该写进 `locales/*.yml` 的 `commands.<name>`（见 `i18n.md`），而不是写在声明里。

## 6. 指令配置

```ts
ctx.command('foo', '描述', {
  authority: 3,          // 最低权限等级，默认 1
  permissions: ['foo.use'], // 权限列表（配合 permissions 机制）
  checkUnknown: true,     // 拒绝未知选项
  checkArgCount: true,    // 参数个数校验
  hidden: true,
  handleError: true,      // 自定义错误处理
})
```

权限等级来自 `session.user.authority`（内置 `user` 表），可用 `@koishijs/plugin-admin` 的 `authorize` 指令调整。速率限制等能力由社区插件 `koishi-plugin-rate-limit` 提供。

## 7. 子指令

```ts
ctx.command('foo/bar')    // 层级式：foo bar
ctx.command('foo.bar')    // 派生式：foo.bar
ctx.command('foo').subcommand('bar')
```

层级式子指令会继承父指令的上下文与配置。

## 8. `Argv` 对象

```ts
ctx.command('test <x>').action((argv, x) => {
  argv.session        // 当前 Session
  argv.args           // 参数数组
  argv.options        // 选项对象
  argv.next           // 中间件 next，用于「未处理则交给下游」
  return argv.session.text('.result', [x])
})
```

`argv.next` 可用于「条件满足才拦截」：

```ts
ctx.command('debug')
  .action(({ next }) => next())
```

## 9. 交互式指令

```ts
ctx.command('bind').action(async ({ session }) => {
  await session.send('请输入用户名：')
  const name = await session.prompt(30_000)  // 超时返回 undefined
  if (!name) return '输入超时。'
  return `你好，${name}！`
})
```

- `session.prompt(timeout?)`：等待同一会话的下一条输入；
- `session.prompt(callback, { timeout })`：自定义解析；
- `session.suggest({ actual, expect, suffix })`：候选选择（`suffix` 必填，可传空串）；
- `session.execute('help')`：在指令里触发另一条指令。

## 10. 常见问题

| 问题 | 原因 |
| --- | --- |
| 指令不触发 | 指令名与已有插件冲突（后加载失败）；被 `~` 停用；过滤器不匹配；前缀配置 |
| 参数拿到的是字符串 | 没声明类型域，如 `<n:number>` |
| `-h` 不显示帮助 | 未安装 help 插件 |
| 选项名是 `fooBar` 而代码写 `foo-bar` | 长选项自动转驼峰 |
| 指令里 `session.user` 为 `undefined` | 没配置数据库，或没用 `userFields` 声明字段 |
