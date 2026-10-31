# Personal Skillset

> 个人 AI Agent 技能库：把可复用的工作流与领域知识沉淀成「技能包」，按需加载、即插即用。

每个技能是一个独立目录，入口固定为 `SKILL.md`（YAML frontmatter + 正文）；
深水区细节放在目录内的 `references/`，可执行模板放在 `assets/`。
**本 README 只做导航，不写具体技能内容** —— 技能怎么写、怎么用，进对应目录看。

## 技能一览

| 技能 | 一句话 | 适用场景 |
| --- | --- | --- |
| [`koishi-plugin-development`](./koishi-plugin-development/) | Koishi v4 插件开发全流程指南：骨架 → 配置 → 指令 → 数据库 → 发布 | 编写 / 修改 / 审查 / 发布 `koishi-plugin-*`；排查 `ctx.command`、`ctx.model`、热重载、i18n 问题 |

> 后续技能按 `kebab-case/` 目录平铺新增，并同步更新上表与下方「技能详情」。

## 目录结构

```text
personal-skillset-bigxingyun/
├── README.md                        # 导航（本文件）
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
