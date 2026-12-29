# Personal Skillset

> 个人 AI Agent 技能库：把可复用的工作流与领域知识沉淀成「技能包」，按需加载、即插即用。

每个技能是一个独立目录，入口固定为 `SKILL.md`（YAML frontmatter + 正文）；
深水区细节放在目录内的 `references/`，可执行模板放在 `assets/`。
**本 README 只做导航，不写具体技能内容** —— 技能怎么写、怎么用，进对应目录看。

## 技能一览

| 技能 | 一句话 | 适用场景 |
| --- | --- | --- |
| [`chatluna-v2-plugin-development`](./chatluna-v2-plugin-development/) | 基于 Cordis 4 开发、调试、测试和发布 ChatLuna v2 插件 | 数据查询、图片卡片、OneBot 联调、AI 工具、消息推送、WebUI 和部署验收 |
| [`koishi-plugin-development`](./koishi-plugin-development/) | Koishi v4 插件开发全流程指南：骨架 → 配置 → 指令 → 数据库 → 发布 | 编写 / 修改 / 审查 / 发布 `koishi-plugin-*`；排查 `ctx.command`、`ctx.model`、热重载、i18n 问题 |

> 后续技能按 `kebab-case/` 目录平铺新增，并同步更新上表与下方「技能详情」。

## 目录结构

```text
personal-skillset-bigxingyun/
├── README.md                        # 导航（本文件）
├── chatluna-v2-plugin-development/
│   ├── SKILL.md                     # 开发方式和验收步骤
│   ├── agents/openai.yaml           # Codex 技能信息
│   ├── references/                  # 工程、运行时、查询、AI、图片投递与发布
│   ├── assets/command/              # 独立 ESM 指令插件
│   └── scripts/                     # 宿主识别、指令冒烟和归档校验
└── koishi-plugin-development/
    ├── SKILL.md                     # 入口：任务分流表 + 十条硬规则 + 故障速查
    ├── references/                  # 11 篇专题，按需加载，不必通读
    │   ├── plugin-anatomy.md        # 插件形态与元属性
    │   ├── config-schema.md         # Schema 配置与控制台表单
    │   ├── lifecycle.md             # ready / dispose / fork、热重载
    │   ├── services.md              # inject、自定义 Service
    │   ├── commands.md              # 指令、参数、选项、子指令
    │   ├── events-middleware.md     # 事件、中间件、自定义事件
    │   ├── elements.md              # h() / JSX、消息元素
    │   ├── database.md              # ctx.model、CRUD、观察者
    │   ├── i18n.md                  # 多语言与指令本地化
    │   ├── delivery.md              # 构建、测试、发布上架
    │   └── review-checklist.md      # 交付前审查清单
    └── assets/
        └── plugin-template/         # 可直接编译的插件脚手架（含 mock 测试）
```

## 快速开始

以下以 `koishi-plugin-development` 为例。安装 ChatLuna v2 技能时，将复制命令中的目录名替换为 `chatluna-v2-plugin-development`。

```powershell
git clone git@github.com:bigxingyun/personal-skillset-bigxingyun.git

# 安装到用户级技能目录（对所有项目生效）
Copy-Item -Recurse .\personal-skillset-bigxingyun\koishi-plugin-development `
  "$env:USERPROFILE\.agents\skills\"
```

```bash
# macOS / Linux
cp -r personal-skillset-bigxingyun/koishi-plugin-development ~/.agents/skills/
```

采用通用的 Agent Skill 目录约定（目录 + `SKILL.md` + `name`/`description` frontmatter），
任何按此约定加载技能的 Agent 都可直接使用。DeepSeek Harness 的常见发现路径（优先级从高到低）：

| 优先级 | 路径 | 作用域 |
| --- | --- | --- |
| 高 | `<project>/.dsh/skills/` | 当前项目 |
| 高 | `<project>/.agents/skills/` | 当前项目 |
| 低 | `<dshHome>/skills/` | 当前用户 |
| 低 | `<agentsHome>/skills/`（即 `~/.agents/skills/`） | 当前用户 |

> 同名技能只保留一份。项目级会遮蔽用户级目录，两份共存时改动容易「不生效」。

装好之后直接说需求即可，例如：

> 帮我写一个 koishi-plugin-roll，支持 `roll 2d6`，并把结果写进数据库统计。

## 技能详情

### chatluna-v2-plugin-development

面向 **ChatLuna v2、Cordis 4 和 Node.js 24**。从 [技能入口](./chatluna-v2-plugin-development/SKILL.md) 选择独立包、实例工作区或主仓库插件的开发方式。

- [工程与交付](./chatluna-v2-plugin-development/references/packaging.md) 涵盖清单、Koishi 兼容层、加载、构建和离线交付。
- [运行时开发](./chatluna-v2-plugin-development/references/runtime.md) 涵盖指令、权限、消息路由、订阅、配置回写和数据存储。
- [AI 与 WebUI](./chatluna-v2-plugin-development/references/extensions.md) 涵盖工具注册、模型调用、会话上下文与控制台页面。
- [数据查询与测试](./chatluna-v2-plugin-development/references/data-queries.md) 涵盖数据口径、趋势、缓存、限流和取消。
- [图片与消息排障](./chatluna-v2-plugin-development/references/image-delivery.md) 涵盖布局、字体、OneBot 编码、NapCat 联调和回执处理。
- [部署与发布](./chatluna-v2-plugin-development/references/release.md) 配有[归档校验脚本](./chatluna-v2-plugin-development/scripts/verify-package.mjs)，用于核对制品、可选依赖隔离和下载完整性。
- [宿主识别脚本](./chatluna-v2-plugin-development/scripts/inspect-host.mjs)：只读检查目标宿主提交、Node、依赖版本与实际模块解析。
- [指令模板](./chatluna-v2-plugin-development/assets/command/) 配有[冒烟测试脚本](./chatluna-v2-plugin-development/scripts/smoke-command.mjs)，用已安装依赖的 v2 宿主和模拟私聊、群聊验证两轮加载、文字或图片回复和卸载。

### koishi-plugin-development

面向 **Koishi v4.18** 的插件开发手册，依据 [Koishi 官方开发指南](https://koishi.chat/zh-CN/guide/) 与官方脚手架 `@koishijs/scripts` 整理。

- **入口**：[`SKILL.md`](./koishi-plugin-development/SKILL.md) —— 先建立三条心智模型，再按任务分流表跳转，最后过一遍十条硬规则。
- **覆盖范围**：插件形态（函数 / 类 / Service）、`name`/`Config`/`inject`/`reusable` 元属性、Schema 配置与控制台表单、指令参数与选项、事件与中间件、消息元素、数据库模型与 CRUD、i18n、热重载与副作用回收、mock 测试、构建与 npm 发布。
- **附带模板**：[`assets/plugin-template/`](./koishi-plugin-development/assets/plugin-template/) —— 独立 npm 包结构，含 TypeScript 严格模式配置、双语 locales、mock 测试与发布字段。
- **验证基线**：模板以 `koishi@4.18.11` + TypeScript 5.9 `strict` 编译通过，并在 `@koishijs/plugin-mock` 下跑通指令回复与无匹配不回复；文档中的 API 均对照 `.d.ts` 核对。

## 收录约定

新增技能时遵循以下规则，保证导航长期可维护：

1. **一个技能一个目录**，目录名与 `SKILL.md` 的 `name` 一致，使用 `kebab-case`。
2. **`SKILL.md` 必须带 frontmatter**：`name` 与 `description`；`description` 要写清「做什么 + 什么时候用 + 触发词」，Agent 靠它决定是否加载。
3. **渐进披露**：`SKILL.md` 只放决策入口与硬规则，细节拆进 `references/*.md`，模板放 `assets/`；不要让入口文件无限膨胀。
4. **目录自包含**：模板、脚本、示例都放在本技能目录内，不跨技能引用。
5. **同步导航**：新增或重命名技能时，同一个 commit 内更新本 README 的「技能一览」「目录结构」「技能详情」。

---

个人使用为主，未附许可证；引用外部文档与代码时请遵守其原始许可。
