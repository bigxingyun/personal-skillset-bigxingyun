# 图片与消息排障

实测环境包括 Cordis 4 快照 `e947310b`、OneBot 适配器 6.9.5、NapCat 4.18.42、Node 24 和 Linux x64。升级时核对实际安装版本。分开跟踪普通指令返回、手动 `ctx.chat.send`、模型回复和工具文件块。

## 先定位图片在哪一步消失

| 观察结果 | 下一步 |
| --- | --- |
| 群里 @ 后完全无响应 | 先确认有入站事件并进入 action。用同一目标对照帮助、显式文字、显式图片和默认图片。核实前缀、真正的 @ 消息段、账号、权限、触发规则及中间件拦截。复制文字“@昵称”可能不带提及元素。 |
| 只有默认图片无响应 | 在同一 action 记录选择格式、查询成功、PNG 字节数、投递分支和回执类别。先定位最后成功一步。能单独画图并不能证明指令已触发。 |
| 指令要求图片，却返回完整数据文字 | 核实格式后缀、实际插件入口、渲染并发限制和异常回退。先直接调用绘图函数，让异常可见。 |
| 本地能画图，服务器只回文字或有方框 | 在运行 ChatLuna 的容器或主机内，以同一服务用户和相同 Node 版本检查可选依赖、字体及实际 PNG。 |
| 能生成 PNG，OneBot 却发不出 | 检查编码后 `image.data.file` 的协议和长度。仅看到 Satori 的 `img` 不能证明 NapCat 能读取。 |
| 平台返回成功但收件端未确认 | 保存本次发送的消息 ID，用 `get_msg` 核对消息类型、图片段、大小和目标。区分服务端回读与手机实际显示。 |

日志只记录阶段、错误类别、平台、字节数和协议前缀。不要静默吞掉绘图异常，也不要记录整段 base64、登录链接、令牌或无关会话内容。保留文字回退，卸载触发的 AbortError 应继续传递。

## 卡片布局与资源预算

- 按容器内宽扣掉左右留白和列间距，再分配各列。用真实字体和字重的 `measureText` 测量。标题、图例、坐标标签与图形各留间隔，最后一列要计入半径、描边或最宽标签的一半。背景装饰按所属区域裁剪，数据越界先改布局。
- 先测量再绘制。父容器底边取所有子元素底边最大值加内边距，脚注按换行高度计算。关闭详细指标时左侧头像与分路标签仍占高度。实测曾出现右侧仪表盘越界、标题紧贴弧线和精简卡标签伸出底板。拥挤时减少重复头像或换成并列指标卡，保留英雄、核心数据和小号来源。
- 长标签按可用宽度缩放到可读下限，再按字形边界截断加省略号。数值和负号保留完整。折线按真实日期排布，缺值断线，平线居中，空序列避免无穷值，独立缩放时标明单位和口径。
- 头像下载只允许可信来源和路径，限制重定向、超时、并发、流式字节和解码前尺寸。限量缓存缩略图，失败用占位。绘图模块可选时延迟导入，控制并发与画布上限，渲染失败可直接用同一次查询的文字。
- 自动测试断言图形包围盒在父容器内、文字与相邻区域无重叠。分别生成长名、多分路、满榜、无详细指标、无图标、0%、100%、缺日和长脚注样图。用目标 Linux 字体和本地字体查看实际 PNG。只检查图片宽高或解码成功无法证明布局正确。

## Linux 绘图环境

在插件实际安装目录运行以下检查。仅在使用对应库时执行。

```sh
node -p "process.version + ' ' + process.platform + '/' + process.arch"
node -e "const c=require('@napi-rs/canvas'); console.log(c.GlobalFonts.families.map(f=>f.family)); console.log(require.resolve('image-size'))"
fc-list :lang=zh family
fc-match -f '%{file}\n' 'Noto Sans CJK SC'
```

- 装包时省略 optional 依赖可能同时丢掉画布和平台原生模块。核对架构、glibc / musl 及实际导入结果。在目标系统安装依赖，跨系统只复用可移植构建文件。
- Debian / Ubuntu 可用 `fonts-noto-cjk`，Alibaba Cloud Linux 3 可用 `google-noto-sans-cjk-ttc-fonts`。安装在绘图进程所在环境，重启进程后复测。
- 实测 fontconfig 列出 SC，画布仅枚举同一 TTC 中排首位的 `Noto Sans CJK JP`。优先选 SC。对覆盖中文的合并字体允许 JP 等已验证的候选族。用实际中文、数字、标点及长标签绘制并查看样图。不要把任意日文字体当作完整中文字体。

## 普通指令如何回图

从 action 的 `argv.session?.platform` 判断目标。仅凭存在 `chatluna_storage` 无法判断适配器是否会解析内部引用。

- **Web**。在 `platform === 'web'` 且存储可用时，调用 `createTempFile(png, 'card.png', { mimeType: 'image/png' })`，返回图片元素，src 用 `storage://` 加文件 ID。Web 投递桥会映射到 `/files/<id>`。存储缺失或写入失败可回退内联 PNG。核对 `packages/chat/web/src/delivery.ts`。
- **OneBot**。传 `h.image('data:image/png;base64,' + png.toString('base64'))` 或等价的 Satori 图片元素。适配器将其转成 `{ type: 'image', data: { file: 'base64://…' } }`。实测普通指令直接返回 `storage://` 会原样传到 NapCat。不同主机或容器也不能假定共享本地文件路径。
- **其他平台**。查看目标适配器的编码器和大小限制。核对宿主 `packages/chat/core/src/session.ts` 与 `packages/chat/core/src/plugins/reply/media.ts` 的实际调用路径，不要将一条管线的行为套到另一条。

回归测试至少包含同一宿主启用存储时的 Web 与 OneBot 分支、存储不可用、仅枚举 JP 的 TTC、无字体和超限回退。Cordis 4 可用 `ctx.provide('chatluna_storage', mock)`。用真实 OneBot 编码器验证最终消息段，并解码比对 PNG 签名、尺寸和字节。参考宿主 `tests/unit/adapter-onebot-encoding.test.ts`。

## 单次投递和回退

宿主有 `chat` 服务且需要判定投递结果时，在顶层指令 action 中检查 `argv.root`、`session.platform` 和 `session.route`。仅匹配需要手动发送的分支时调用 `await chat.send(session.route, fragment, { session, hold: false })`，随后返回 `undefined`。嵌套指令始终把结果返回给调用方。服务或路由缺失时保留宿主普通返回路径，避免同时返回和手动发送。

| 观察到的结果 | 处理 |
| --- | --- |
| 有消息 ID、已托管 `held` 或带 `blockedReason` | 分别记为有回执、排队或被拦截。均不重发。 |
| 单图、无 ID、未托管且未拦截，媒体报告明确 `failed:*` | 核实无部分成功，再按产品约定最多尝试一次纯文字。 |
| `ChatDeliveryError.cause` 明确为该发送动作被拒 | 先核实安装版本的错误结构。该项目只对单个 `send_private_msg` 或 `send_group_msg` 的明确拒绝回退。实测含 `AggregateError.errors` 和 retcode 1200，不能仅靠异常名判断。 |
| 超时、空回执、混合错误、异步受理或状态不明 | 记录未确认，查已有回执。OneBot retcode 1 可表示异步受理。停止自动重发，避免图片和文字双发。 |
| 插件卸载或调用取消 | 结束当前请求，禁止在取消后发送补偿消息。 |

核对 `packages/chat/core/src/plugins/reply/deliver.ts` 与适配器实现。模拟平台拒绝、空回执、托管、拦截、取消和嵌套调用时，断言回复次数及目标，避免日志或断言泄露图片与会话信息。

## 模拟与真实联调

```powershell
# $fixture 是项目提供的离线 HTTP 替身文件路径。无外部请求时可省略 --import。
$fixtureUrl = ([uri](Resolve-Path -LiteralPath $fixture).Path).AbsoluteUri
node --import $fixtureUrl "$skill/scripts/smoke-command.mjs" $hostRoot $entry '/王者 趋势 小乔 图片' --png --both
```

[冒烟脚本](../scripts/smoke-command.mjs) 的可选配置 JSON 路径放在期望文本或 `--png` 后。`--both` 模拟私聊和群聊，包含两轮加载与卸载。`--png` 只检查单张内联 PNG 的头尾、尺寸与 OneBot 编码字节，不解码像素、不接入存储或真实投递服务。宿主适配器升级后先核对 `OneBotMessageEncoder.visit` 的接口。测试 Web 与 OneBot 同时启用存储时需另建带服务的场景。

- 仅在用户授权的账号和目标内发测试消息。可先把适配器接到回环测试端，注入一条模拟私聊指令，捕获编码结果，再仅向登录账号本人发送一次。报告中注明哪些环节模拟、哪些环节实发。发送超时先查回执，避免重复发送。
- 本次 NapCat 备份程序在 Release 资产中。下载校验后检查镜像入口。容器显示 Up 时进程仍可能只是 `sleep infinity`，特别是在临时容器提交新镜像后。核对实际入口、服务端口和登录状态。遇到 `xvfb-run: xauth command not found` 时补齐 xauth 或在隔离容器中显式启动禁用 TCP 监听的 Xvfb。
- 本次版本的 HTTP 适配器发 `Token`，NapCat 认证期望 `Bearer`，结果为 403。可用带认证的 WebSocket。NapCat 的 `/api` 路径仅处理 API，不上报聊天事件。需要自然入站时，先确认接收范围和过滤策略，再改为事件连接，验证一条真实入站。不要为排错关闭认证。
- 宿主机没有 Docker 时确认是否使用 Podman。单有端口映射或 WebUI 可达无法证明 QQ 在线。检查实际监听、`get_login_info`、`get_status` 的 online/good、ChatLuna 适配器重连和近期入站。容器运行时也可能已回到扫码登录。
- 需用户扫码时，在验证准备就绪后取当前登录二维码，检查生成时间并在私密会话中实际展示可扫码图片。不要只发送远程路径、解码链接或复用旧图。过期时刷新，用户确认后重新检查状态。不要将二维码、凭证或收件人写入技能和仓库。
- 限本人实发时从本次登录信息获取目标并核验，禁止改用群或其他联系人。只发送本轮生成、已检查的图片，记录本轮回执再回读。可核对私聊类型、目标、发送者、图片段和大小，平台转码时大小可能变化。无确认时先排查，不重复发送。模拟入站加真实发送仅能证明出站。自然入站问题还需真实指令从目标会话触发。
- 远程控制台、安全切换和 npm 验收见[部署与发布](release.md)。
