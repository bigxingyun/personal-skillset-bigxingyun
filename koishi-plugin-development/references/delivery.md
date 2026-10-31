# 环境、构建、测试与发布

来源：[环境搭建](https://koishi.chat/zh-CN/guide/develop/setup.html)、[工作区开发](https://koishi.chat/zh-CN/guide/develop/workspace.html)、[启动脚本](https://koishi.chat/zh-CN/guide/develop/script.html)、[发布插件](https://koishi.chat/zh-CN/guide/develop/publish.html)、[编写测试](https://koishi.chat/zh-CN/cookbook/practice/testing.html)

## 1. 环境

- Node.js 18+（推荐当前 LTS；本项目验证于 Node 24）
- npm / yarn / pnpm 任一；官方模板基于 yarn workspaces，但 npm 也可用
- Git（强烈建议，便于回滚与协作）

```sh
node -v
npm -v
git --version
```

## 2. 创建项目与插件

### 新建一个 Koishi 应用

```sh
npm init koishi@latest
# 或
yarn create koishi
```

### 在应用里新建插件（模板项目 / `@koishijs/scripts`）

```sh
npm run setup <name>            # 交互式创建插件
npm run setup <name> -c         # 带控制台扩展
npm run setup <name> -m         # monorepo 形式
npm run setup <name> -G         # 跳过 git 初始化
npm run setup @alice/example    # 私域包名
```

生成的目录：

```text
root/
├── external/example/
│   ├── src/index.ts
│   └── package.json
├── koishi.yml
└── package.json
```

所有命令都要在**应用目录**（`koishi.yml` 所在目录）执行。

### 独立仓库（不用模板项目）

复制 `assets/plugin-template/`，替换占位符，然后：

```sh
npm install
npx tsc --noEmit      # 类型检查
npm run build         # 产物到 lib/
```

## 3. 开发模式（热重载）

`package.json`：

```json
{
  "scripts": {
    "dev": "cross-env NODE_ENV=development koishi start -r esbuild-register -r yml-register",
    "start": "koishi start"
  }
}
```

```sh
npm run dev
```

- `esbuild-register` 让 Node 直接运行源码 `.ts`，**不需要先构建**；
- `yml-register` 支持 `.yml` 配置与本地化文件；
- `@koishijs/plugin-hmr` 监听文件变化并重载对应插件：

```yaml title=koishi.yml
plugins:
  group:develop:
    $if: env.NODE_ENV === 'development'
    hmr:
      root: '.'
      ignore:
        - some-file
```

Linux 上文件监听数量不足会报 `ENOSPC`，调整 `fs.inotify.max_user_watches`，或把 `root` 收窄到 `external/<你的插件>`。

在控制台「插件配置」里添加你的插件并启用，改代码后会自动重载。**沙盒**面板可以模拟聊天，不必真接平台。

## 4. 构建

```sh
npm run build            # 构建全部插件
npm run build example    # 只构建某个
```

产物：

- 后端 → `external/example/lib`
- 前端（控制台扩展）→ `external/example/dist`

构建由 `yakumo` + esbuild/tsc 完成，`tsconfig` 只产 `.d.ts`（`emitDeclarationOnly`）。

## 5. 添加依赖

```sh
npm install <deps> -w koishi-plugin-example
npm install <devDeps> -DW
```

`-w` 指定 workspace（包名），`-D` / `-P` 分别对应 dev / peer 依赖。

## 6. 测试

安装：

```sh
npm i mocha chai @koishijs/plugin-mock @koishijs/plugin-database-memory @types/mocha @types/chai -DW
```

`tests/index.spec.ts`：

```ts
import { Context } from 'koishi'
import mock from '@koishijs/plugin-mock'
import memory from '@koishijs/plugin-database-memory'

const app = new Context()
app.plugin(mock)
app.plugin(memory)

app.middleware(({ content }, next) => {
  if (content === '天王盖地虎') return '宝塔镇河妖'
  return next()
})

const client = app.mock.client('123')

before(() => app.start())
after(() => app.stop())

it('middleware', async () => {
  await client.shouldReply('天王盖地虎', '宝塔镇河妖')
  await client.shouldNotReply('宫廷玉液酒')
})

it('command with authority', async () => {
  app.command('foo', { authority: 2 }).action(() => 'bar')
  await app.mock.initUser('123', 1)
  await client.shouldReply('foo', '权限不足。')
})
```

常用 API：

| API | 作用 |
| --- | --- |
| `app.mock.client(userId)` | 模拟某个用户 |
| `client.shouldReply(input, expected?)` | 断言有回复（可断言内容） |
| `client.shouldNotReply(input)` | 断言无回复 |
| `app.mock.initUser(id, authority)` | 初始化用户（含权限） |
| `app.mock.receive(...)` | 更底层的消息注入 |

要点：**必须 `await app.start()`**，否则插件与中间件未就绪。

## 7. 版本与发布

### 更新版本

```sh
npm run bump example -3          # patch
npm run bump example -2          # minor
npm run bump example -1          # major
npm run bump example -p          # 预发布
npm run bump example -v 2.0.0    # 指定版本
```

### 发布

```sh
npm run pub              # 发布所有版本号变化过的插件
npm run pub example
npm run pub example --debug
```

国内镜像下可能报 `No token found ...`，改用官方 registry：

```sh
npm run pub -- --registry https://registry.npmjs.org
```

### 准入条件（上架插件市场）

`package.json` 必须满足：

- `name` 为 `koishi-plugin-*`、`@bar/koishi-plugin-*` 或 `@koishijs/plugin-*`（`*` 仅含小写字母、数字、`-`）
- `version` 合法 semver
- `peerDependencies` **必须包含 `koishi`**
- 不能 `"private": true`
- 最新版本未被弃用

```json title=package.json
{
  "name": "koishi-plugin-example",
  "version": "1.0.0",
  "description": "示例插件",
  "main": "lib/index.js",
  "typings": "lib/index.d.ts",
  "files": ["lib", "dist"],
  "license": "MIT",
  "keywords": ["chatbot", "koishi", "plugin", "example"],
  "peerDependencies": { "koishi": "^4.18.11" },
  "devDependencies": { "koishi": "^4.18.11" },
  "koishi": {
    "description": { "en": "Example plugin", "zh": "示例插件" },
    "service": {
      "required": ["database"],
      "optional": [],
      "implements": []
    }
  }
}
```

发布后到进入市场有延迟（通常 15 分钟内）。

### 弃用

```sh
npm deprecate koishi-plugin-example "this plugin is deprecated"
```

## 8. 从源码二次开发

```sh
npm run clone koishijs/koishi-plugin-forward   # 克隆到 external/
npm run clone koishijs/koishi                  # 克隆 Koishi 本体
npm run build -w @root/koishi
```

模板项目已内置 `koishi`、`satori`、`minato` 的路径映射，克隆后 `npm run dev` 会直接使用它们的 TS 源码。

## 9. 发布前自检

- [ ] `npx tsc --noEmit` 通过
- [ ] 在控制台里启用、停用、再启用，功能正常且无重复注册
- [ ] 修改代码触发 HMR，行为正确
- [ ] mock 测试覆盖核心指令/中间件
- [ ] `files` 包含 `lib`（和 `dist`），`locales` 已随构建产出
- [ ] `peerDependencies.koishi` 已填写版本范围
- [ ] README 写明安装与配置方式
