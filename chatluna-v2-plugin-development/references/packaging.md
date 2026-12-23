# 工程、加载与交付

以下路径相对 v2 源码根，`../` 指可选的同级示例工程。先确认用户希望交付独立源码、压缩包、离线目录还是仓库变更。

## 包身份与兼容层

1. 第三方包用 `chatluna-plugin-foo` 或 `@scope/chatluna-plugin-foo`，关键词加 `chatluna-plugin`。看 `packages/market/core/src/ecosystem.ts`。列表的 `ecosystemOf` 看名称，已安装清单的 `memberOf` 需要 `peerDependencies.chatluna` 且名称匹配或存在 `cordis` 键。按目标版本写 peer 范围。`cordis.description` 放中英描述，`cordis.service` 反映服务需求，`chatluna.icon` 等存扩展字段。市场能搜到还取决于索引收录。
2. **运行时另有判断。** `packages/runtime/koishi/src/index.ts` 尝试解析 `<specifier>/package.json`。能读到时，`shared.ts` 的 `isKoishiManifest` 只要发现顶层 `koishi` 或 `peerDependencies.koishi` 就会让加载器走 `wrapKoishiPlugin`。同一个包可能既被市场归为 ChatLuna 又被运行时包装。仅做类型补全时可在 devDependencies 提供 Koishi 并 `import type {} from 'koishi'`。单纯 `inject = ['koishi']` 不会触发包装。
3. `wrap.ts` 合并 `koishi.service` 与代码 `inject`，可选服务不阻塞启动，必需列表既无 `satori` 也无 `koishi` 时补 `koishi`。原生入口直接声明 Cordis 的依赖，勿依赖兼容层补齐。`hooks.ts` 在宿主共享 Koishi、Satori、Schemastery 等模块，minato 映射到 Cordis 数据库。不要把另一份框架运行时打进 bundle。直接 file URL 加载与按包名加载的清单解析可能不同，依赖包装的插件要测实际加载方式。
4. `../chatluna-plugin-mhy-status` 是原生 JS 示例，`../chatluna-plugin-mys-push` 是依赖 Koishi peer 的 TS 示例。后者的 `Host`、兼容分支和私聊地址只适用于其目标环境。真正的 Koishi 生态包按目标实例的 Koishi 管理入口加载，勿凭使用了指令 API 就把 v2 原生包放进 Koishi 配置。

## 新建和接入

- 独立 ESM 可从 [示例](../assets/command/index.js) 和 [清单](../assets/command/package.json) 开始。示例把仅由宿主提供、未直接导入的两个 peer 标为 optional，便于单独安装。需要运行时导入的包要确保部署时能解析。独立包不要照抄 `workspace:*`。依赖 `@chatluna/*` 时核实目标工作区、vendor 或发布源确实提供，不能假定 npm 上有同版本。
- JS 直接加载时发布入口及运行时引用的所有目录。独立 TS 可参照 `../chatluna-plugin-mys-push/tsconfig.json` 的 NodeNext、`src → lib`、声明输出和相对导入 `.js` 后缀。保持 `type`、`main`、`types`、`exports["."]`、`exports["./package.json"]` 和 `files` 一致，有声明时 types 条件放在 default 前。运行 `prepack` 后验证产物，不让根目录转发入口掩盖 `lib` 缺失。
- 在有启动器的开发项目，`chatluna new plugin weather --dir . --group extensions` 可加 `--scope`、`--service`、`--webui`。见 `packages/cli/launcher/src/plugins/packages.ts` 和 `src/instance/scaffold.ts`。它会创建 `external/weather`、尝试在顶层目标组写条目并在有 package.json 时安装依赖。代码里的 `noInstall` 未在该 CLI 暴露。`--service` 只生成类，需用入口挂载，`--webui` 还需接入服务端和页面。按实际用途调整默认的 `inject = ['chatluna']`。
- 已有独立目录可用 `chatluna link "D:\plugins\chatluna-plugin-weather" --dir .`。它会改实例 dependencies 并执行安装，仍需在插件树按包名启用。反向命令为 `chatluna unlink chatluna-plugin-weather --dir .`。Yarn 用 portal，pnpm 用 link，npm/bun 用 file。已链接的包从源目录维护。
- `cordis.yml` 可能只负责启动，跟随 `@cordisjs/plugin-cli-cordis` 的 `config.path` 找实际插件树。模板可看 `chatluna.template.yml`。将下列条目并入 `extensions`（标签“扩展”）组的 `config` 列表。避免重复注册、重写其他配置或把运行中实例数据复制到示例里。

```yaml
- id: v2-greet
  name: chatluna-plugin-v2-greet
  config:
    greeting: 早上好
```

- Windows 离线交付参考 `../chatluna-plugin-mhy-status/scripts/portable.js`。在新输出目录放已构建文件、清单、锁文件及生产依赖。使用 `pathToFileURL(resolve(entry)).href` 生成指向实际 JS 文件的 `name`，路径移动后重算，中文和空格也要测试。与按包名加载二选一。用复制后的目录验证，避免从开发目录意外解析依赖。

## 测试与排障

- 独立包遵循其锁文件和 scripts。有 npm 锁文件的干净目录可 `npm ci`，按包运行 `npm test`、`npm run build`、`npm run test:v2`。安装前确认脚本影响，已有可用依赖无需重装。对于上文两个独立插件的集成测试，可在各自目录直接执行 `node tests/cordis.mjs` 或构建后的 `node tests/v2-smoke.mjs`。默认读取相邻镜像，`CHATLUNA_V2_DIR` 可覆盖。前者模拟指令与投递，后者模拟外部 API 与机器人。
- 交付 npm 包前查 `npm pack --dry-run --json`，再把真实 tgz 解到干净临时项目，装生产依赖或接入目标宿主。核对入口、声明、静态资源、README、无私有数据，并复跑关键功能。预览打包也可能执行生命周期脚本。Windows 上若 `npm` 指向失效的全局入口，用 `Get-Command npm -All` 排查，核实实际安装位置后运行 `npm --version`。
- 主仓库按当前 `AGENTS.md`。官方插件路径与 `@chatluna/<basename>` 对应，检查依赖、`tsconfig.json` references 和插件树。内核不反向导入插件实现。使用其他插件提供的服务需声明 peer，类型引用配 devDependencies。仓库内相对导入省略后缀。非平凡变更配中英 Agent Notes 和行为测试，按仓库要求检查 changelog。
- 主仓库使用自己的 Yarn。Windows 上用 `Get-Command yarn -All` 确认是否存在 Hadoop 同名命令。核实 `.yarnrc.yml` 的 yarnPath，当前可从根目录执行 `node .yarn/releases/yarn-4.18.1.cjs --version`，将后续 `yarn` 替换为这个完整入口。`tsconfig.base.json` 的 `emitDeclarationOnly` 意味着类型检查不生成 JS。`lib` 只有 `.d.ts` 或包无法解析时先检查实际输出，再按需 `yarn build`（Yakumo 的 tsc、rolldown、WebUI）。按范围跑 `yarn vitest run tests/unit/cli-template.test.ts tests/unit/plugin-market.test.ts` 等。提交前按仓库运行 `yarn lint`、`yarn lint:repo`、`yarn typecheck`、`yarn test:unit`。`external/` 受 Git 忽略，仓库门禁不全面覆盖它，单独验证其包。
- 启动无响应时按顺序核对树中的组、条目和停用状态，实际包入口、Schema 加载错误、兼容层和等待中的依赖，最后核对指令前缀、权限及平台路由。脚手架成功、包可导入、插件已激活和消息能送达是四个独立检查。
