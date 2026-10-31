# 消息元素

来源：[消息元素](https://koishi.chat/zh-CN/guide/basic/element.html)、[标准元素](https://koishi.chat/zh-CN/api/message/elements.html)、[Message API](https://koishi.chat/zh-CN/api/message/api.html)

消息元素是跨平台的消息抽象：你写 `<at>`，适配器负责转换成 QQ 的 at、Discord 的 mention、Telegram 的 text_mention。

## 1. 两种构造方式

### `h()` 函数

```ts
import { h } from 'koishi'

h('message')                        // 只给标签名
h('quote', { id })                  // 属性对象
h('p', {}, 'hello')                 // 属性 + 内容
h('p', 'hello', h('img', { src }))  // 省略属性对象
```

常用快捷方法：

```ts
h.text('纯文本')
h.at(userId)
h.image('https://koishi.chat/logo.png')
h.image(buffer, 'image/png')        // Buffer → data: URL
h.file(pathToFileURL(resolve(__dirname, 'a.pdf')).href)
```

### JSX

需要在 `tsconfig.json` 配置：

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@satorijs/element"
  }
}
```

```tsx
session.send(<>欢迎 <at id={userId}/> 入群！</>)
session.send(<img src="https://koishi.chat/logo.png"/>)
```

`{}` 里可以写任意表达式。两种写法可以混用：`h('message', <img src="..."/>)`。

## 2. 标准元素速查

### 基础

| 元素 | 用途 | 关键属性 |
| --- | --- | --- |
| `text` | 纯文本 | 内容 |
| `at` | 提及用户 | `id` / `role` / `type`（`all`、`here`） |
| `sharp` | 提及频道 | `id`、`name` |
| `a` | 链接 | `href` |

```tsx
<>欢迎 <at id={userId}/> 入群！</>
<at type="all"/>
```

### 资源

`img` / `audio` / `video` / `file`，通用属性：`src`、`title`、`cache`、`timeout`。

- `img` 额外支持 `width`、`height`
- `audio` / `video` 支持 `duration`、`poster`
- **本地文件**用 `file:` 协议；**内存数据**用 `data:` 协议

```ts
import { pathToFileURL } from 'url'
import { resolve } from 'path'

h.image(pathToFileURL(resolve(__dirname, 'logo.png')).href)
h.image(buffer, 'image/png')
```

### 修饰

`b`/`strong`、`i`/`em`、`u`/`ins`、`s`/`del`、`spl`（剧透）、`code`、`sup`、`sub`。平台不支持时会被忽略，但子内容保留。

### 排版与元信息

- `br` 换行、`p` 段落
- `message` 一条消息；出现即切分消息，前面的内容先发送
  - `forward` + 子 `message` 可实现合并转发
  - 子元素 `<author id name avatar/>` 可模拟其他用户发言
- `quote` 引用回复：`h('quote', { id })` 或 `<quote id={messageId}/>`
- `author` 作者信息

### 交互

`button`（实验性）：`id`、`type`（`action` / `link` / `input`）、`href`、`text`、`theme`（`primary`、`secondary`、`success`、`warning`、`danger`、`info`）。

点击 `action` 按钮会触发 `interaction/button` 事件。

## 3. 安全：转义与解析

> ⚠️ 直接把用户输入拼进消息里非常危险：用户输入 `<at id="all"/>` 之类的内容会导致意外行为，甚至被当成元素执行。

```ts
import { h } from 'koishi'

h.escape(userInput)    // 转义 < > & 等字符
h.unescape(text)       // 反转义
h.parse(text)          // 字符串 → 元素数组
h.select(elements, 'img')   // 从元素中挑选指定类型
h.transform(elements, { img: (el) => ... })  // 查找并替换
h.transformAsync(...)  // 异步版本
```

- 指令参数默认会被转义，一般不需要手动处理；
- 只有在你**明确要把用户输入当作元素**（例如自定义模板）时才 `h.unescape`，并且要意识到 XSS 风险；
- 发送数据库里的富文本前，先 `h.parse`，再按需过滤。

## 4. 消息组件（Component）

消息组件是可以参与渲染的自定义元素，比普通元素多一层逻辑。

```ts
function Custom(attrs, children, session) {
  return '自定义内容'
}

session.send(<Custom/>)     // 大写开头，仅当前文件可用
```

注册为全局组件后可以小写使用：

```ts
ctx.component('custom', (attrs, children, session) => {
  return '自定义内容'
})

session.send(<custom/>)
```

内置组件：`<execute>`（执行指令）、`<prompt>`（等待输入）、`<i18n>`（国际化）、`<random>`（随机选择）。

## 5. 发送消息的几种方式

```ts
session.send('文本或元素')                    // 被动回复
session.sendQueued('第二条', 1000)            // 队列发送，自动限速，防刷屏
await session.cancelQueued()
session.bot.sendPrivateMessage(userId, '私聊')
ctx.broadcast(['telegram:123'], '广播')       // 需要数据库，自动选受理人
bot.broadcast(['123', '456'], '广播')         // 指定机器人
```

多条消息建议用 `sendQueued`：既能避免顺序错乱，也能降低被平台风控的概率。

## 6. 自检清单

- [ ] 用户输入没有被直接当元素解析（必要时 `h.escape`）
- [ ] 本地图片用 `file:` / `data:` 协议，不是裸路径
- [ ] 多图/图文混排时考虑了平台差异（可能被拆成多条）
- [ ] 频繁发送时用了 `sendQueued`
- [ ] 模板文本走 i18n，而不是在代码里拼中文
