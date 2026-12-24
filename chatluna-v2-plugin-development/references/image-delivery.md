# 图片投递与部署排障

以下问题在 ChatLuna v2 的 Cordis 4 快照 `e947310b`、OneBot 适配器 6.9.5、NapCat 4.18.42、Node 24 和 Linux x64 上复现。升级时先核对实际安装版本和调用路径。这里讨论普通 Koishi 指令的直接回复，模型回复、工具文件块和 `ctx.chat.send` 可能另有媒体处理步骤。

## 先定位图片在哪一步消失

| 观察结果 | 下一步 |
| --- | --- |
| 指令要求图片，却返回完整数据文字 | 核实格式后缀、实际插件入口、渲染并发限制和异常回退。先直接调用绘图函数，让异常可见。 |
| 本地能画图，服务器只回文字或有方框 | 在运行 ChatLuna 的容器或主机内，以同一服务用户和相同 Node 版本检查可选依赖、字体及实际 PNG。 |
| 能生成 PNG，OneBot 却发不出 | 检查编码后 `image.data.file` 的协议和长度。仅看到 Satori 的 `img` 不能证明 NapCat 能读取。 |
| 平台返回成功但收件端未确认 | 保存本次发送的消息 ID，用 `get_msg` 核对消息类型、图片段、大小和目标。区分服务端回读与手机实际显示。 |

日志只记录阶段、错误类别、平台、字节数和协议前缀。不要静默吞掉绘图异常，也不要记录整段 base64、登录链接、令牌或无关会话内容。保留文字回退，卸载触发的 AbortError 应继续传递。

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

## 真实联调与控制台

- 仅在用户授权的账号和目标内发测试消息。可先把适配器接到回环测试端，注入一条模拟私聊指令，捕获编码结果，再仅向登录账号本人发送一次。报告中注明哪些环节模拟、哪些环节实发。发送超时先查回执，避免重复发送。
- 本次 NapCat 备份程序在 Release 资产中。下载校验后检查镜像入口。容器显示 Up 时进程仍可能只是 `sleep infinity`，特别是在临时容器提交新镜像后。核对实际入口、服务端口和登录状态。遇到 `xvfb-run: xauth command not found` 时补齐 xauth 或在隔离容器中显式启动禁用 TCP 监听的 Xvfb。
- 本次版本的 HTTP 适配器发 `Token`，NapCat 认证期望 `Bearer`，结果为 403。可用带认证的 WebSocket。NapCat 的 `/api` 路径仅处理 API，不上报聊天事件。需要自然入站时，先确认接收范围和过滤策略，再改为事件连接，验证一条真实入站。不要为排错关闭认证。
- 控制台和 OneBot 仅绑定回环，通过 `ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15028:127.0.0.1:5028 HOST_ALIAS` 访问。将 HOST_ALIAS 替换为 SSH 主机别名，端口按实际实例调整。若要求代开登录页，使用本实例的授权登录链接，避免在聊天、命令行参数和日志中暴露令牌。前端读取 `?token=` 后主动清除参数，需通过页面账号状态判断登录。HTTP 200 仅能确认页面可访问。

## 打包与发布验收

1. 从真实打包文件解压到新目录，核对入口和绘图模块的哈希，再通过该入口跑集成测试。预览目录名称或启动日志中的路径不能证明内容已更新。避免从源码树的父级 node_modules 意外解析缺失依赖。
2. 发布已验包时传绝对路径或 `./dist/<文件名>.tgz`。裸写 `dist/<文件名>.tgz` 曾被 npm 当成 GitHub 仓库地址而触发 SSH 报错。
3. 发布受理后依次核对官方 registry 的版本、latest、dist 校验值和默认地址实际下载的包。若元数据已更新但 tarball 仍返回 404，检查响应头 Age 和 Cache-Control。本次曾缓存 300 秒。可以用带查询参数的请求排查缓存，但最后仍要用普通 npm 命令验证。不要因短时缓存重复发布。
