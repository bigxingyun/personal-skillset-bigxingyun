# 验证、部署与发布

发布、仓库推送、服务器切换和实际消息是不同操作；仅执行本次授权的步骤。测试失败不发布。实际包、配置和运行版本分别核对。

## 1. 候选包和安装

- 确认包名、版本、项目分支、锁文件、真实加载入口及 registry。SemVer 按数字比较：0.0.7 小于 0.0.62。已占用/倒退版本按实际影响处理，不覆盖发布内容。
- 本地编译与行为测试后检查 `npm pack --dry-run --json`。注意 prepack 可能执行脚本；审阅文件清单、exclude 用户配置、密钥、测试消息、二维码和 cache。
- 生成唯一候选归档，从源码树外的空目录测试安装与实际宿主。避免 Node 沿父目录捡到开发依赖或宿主偶然安装的模块。另建无 optional 依赖环境测试降级；不要卸载用户原有依赖。原生依赖在目标 OS/arch 安装，不复制 Windows node_modules 到 Linux。

PowerShell 示例（当前目录为独立包源码，`$skill` 是本技能绝对路径）：

```powershell
$work = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))).FullName
npm pack --pack-destination $work
if ($LASTEXITCODE) { throw 'pack failed' }
$packages = @(Get-ChildItem -LiteralPath $work -Filter '*.tgz' -File)
if ($packages.Count -ne 1) { throw 'expected one candidate' }
$archive = $packages[0].FullName
node "$skill/scripts/verify-package.mjs" $archive --source .
if ($LASTEXITCODE) { throw 'archive mismatch' }
```

安装后用真实包根 `--installed "$installed"`，另加必要资产 `--check dist/client.js`，无可选依赖环境可用 `--absent '<模块名>'`。脚本检查文件路径、manifest、入口/声明及指定文件 SHA256、整体 SHA256/SHA512，不执行包、不是完整 ESM/平台/安全审计。按包名加载并运行功能和卸载用例；禁止仅比较源码目录。

## 2. 宿主更新与私有部署

1. 用 [inspect-host](../scripts/inspect-host.mjs) 和实际服务命令确认当前宿主版本、用户、Node、入口、数据目录、旧包和回滚点。区分源仓库（可能是强制更新快照）、构建目录和生产运行目录。干净工作区才切换；保留旧提交或分支，不用强制 reset 覆盖用户改动。
2. 若私库只在开发机授权访问，从本机拉取经核验提交；生成源码/跨平台构建归档，两端校验 SHA256，通过已授权 SSH/文件传输送目标机。不要传私钥、token、用户配置或 Windows 原生 node_modules。目标平台按锁文件单独安装。以真正服务用户在隔离目录执行。
3. 低内存机器不同时构建多套或压测生产。记录可用内存、CPU/磁盘与实际压力，限制并发/测试时长/优先级，先在资源更充足机器构建可移植产物。CPU 负载在安装后可能尚未恢复；资源准入超时先核对采样，再决定是否复跑，不能因此关闭硬限。
4. 隔离验证待上线宿主、实际候选、现有已启用插件、权限和真实消息替身。在切换前保留配置/数据及旧运行版本；SQLite 在服务停止或受支持的一致性备份时复制。保持原路径、账号、权限及未知配置；禁止把开发模板覆盖线上配置。升级后检查新进程、端口、WebUI、实际插件入口、启动日志/回执。失败恢复旧运行版本和旧数据，报告具体原因。稳定验证后才清理旧版程序，保留需要的备份。
5. HTTP 200、服务 active、机器人在线、收件端真实可见是不同证据。若只获授权隔离试验，不启动额外真实机器人或改代理、账户和推送设置。

远程 WebUI 优先回环 + SSH 隧道（端口以实例实际配置为准）：

`ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15028:127.0.0.1:5028 HOST_ALIAS`

Windows → SSH 多行脚本优先 UTF-8 无 BOM、LF 文件，二进制用文件传输；核对 CRLF。不要把令牌写入聊天、命令行、日志或仓库。

## 3. 发布已验包

- 有发布权限才核对当前 registry 身份。凭据限定目标 registry、权限和本次授权；不复用一次性授权，不输出或提交密钥。仅提交本次相关文件，保护现有用户改动。
- 使用唯一已验绝对路径 `npm publish "$archive" --registry=https://registry.npmjs.org/`，按项目指定 access/tag。不要从源码重打包。指定相对归档必须带 `./`。
- 查询实际版本与 tag、`dist.integrity`；再下载到不同目录（`npm pack <name>@<version> --pack-destination <download-dir> --ignore-scripts`），用 `verify-package.mjs "$archive" --download "$downloaded" --integrity "$sri"` 校验。短时缓存延迟先查看缓存头，有限等待而不是重复发布。
- 更新 README/使用例、必要兼容变化和版本说明；它是入口，不是开发流水账。结论记录实际包 hash、应用版本、验证范围、未覆盖 (如无 Linux 浏览器) 和回滚/升级方式。不要用“已发布”代替下载验证或实际工作状态。
