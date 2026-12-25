# 部署与发布

按本次约定选择步骤。仅开发时留在本地。Git 推送、npm 发布、服务器切换、真实消息测试和 GitHub Release 各有独立影响。王者荣耀插件约定先验服务器再发 npm，服务器同步到同一版本，不额外创建标签或 GitHub Release。其他项目按各自约定执行。

## 1. 核对版本和交付范围

- 对比当前源码、锁文件、Git 分支、目标 registry 的已发布版本、`dist-tags` 和服务器实际入口。不要从旧的同名 tgz、预览目录名推断版本。核对包名与目标仓库，保留用户无关改动。
- 按 SemVer 数字比较版本。实际案例中 `0.0.7` 低于 `0.0.62`。遇到指定版本倒退或已占用，先解释影响并与用户确认，不能擅改版本或覆盖已发布内容。该插件选择 `0.1.0`，后续兼容修复如 `0.1.1`，新增功能如 `0.2.0`。旧依赖范围可能无法自动升级，文档给出显式升级方法。
- 使用项目包管理器同步清单和锁文件。npm 项目在确认生命周期脚本后可用 `npm version <版本> --no-git-tag-version`。同步帮助、配置说明、升级示例和不兼容项。用 `git diff --check` 和拟提交文件清单排除令牌、配置备份、二维码、测试消息以及构建缓存。

## 2. 在独立目录验证实际归档

按项目脚本执行行为测试、构建、宿主集成测试。检查 `prepack` 等生命周期脚本，预览打包也可能执行代码。审阅 `npm pack --dry-run --json` 的文件清单。以下 PowerShell 示例适用于可信的独立 npm 包，当前目录为源码根，`$skill` 为技能目录。每个命令失败时先处理该错误。

```powershell
$work = (New-Item -ItemType Directory -Path (Join-Path ([IO.Path]::GetTempPath()) ([guid]::NewGuid().ToString()))).FullName
npm pack --pack-destination $work
if ($LASTEXITCODE) { throw 'pack failed' }
$packages = @(Get-ChildItem -LiteralPath $work -Filter '*.tgz' -File)
if ($packages.Count -ne 1) { throw 'expected one candidate' }
$archive = $packages[0].FullName
node "$skill/scripts/verify-package.mjs" $archive --source .
if ($LASTEXITCODE) { throw 'candidate mismatch' }
```

- [校验脚本](../scripts/verify-package.mjs) 依赖 Node 24 和系统 `tar`。仅读取可信本地 npm tgz，不安装或执行包。检查清单、主入口、声明（若声明了 `types`）、可选的额外文件以及归档 SHA-256、SHA-512。适用于普通 `main` 或简单 ESM 根导出。复杂条件导出和资源需另按实际加载方式验证。文件比对只覆盖指定路径，不能代替文件清单审阅。
- 验证消费者安装时，在源码树外的新项目用包管理器安装该绝对路径 tgz，按包名测试导出。需复现锁定依赖时，解到独立空目录后将源码锁文件复制到解包根，再用 `npm ci --omit=dev`。只有确认不依赖安装脚本时再加 `--ignore-scripts`。前者测试消费者解析，后者复现锁文件环境。生产依赖与仅开发依赖分开。
- 将 `$installed` 指向安装后**包根目录**，再执行 `node "$skill/scripts/verify-package.mjs" $archive --source . --installed $installed --check lib/cards/draw.js --check lib/trend.js`。示例文件按实际改动替换。运行项目的宿主测试时让入口明确指向安装目录。王者插件支持 `WZRY_ENTRY`、`CHATLUNA_V2_DIR` 和 `node tests/v2.mjs`，设变量前保留原值，完成后恢复。
- 纯文字回退另装一份 `--omit=dev --omit=optional`。本次在仓库内的 `dist` 下安装时，Node 沿父目录找到了开发用的画布库，导致测试仍返回 PNG。用源码树外的空目录，按安装入口核实解析结果，再设置该项目的 `WZRY_TEXT_ONLY=1` 验证实际文字回复。仅设测试变量不能移除依赖。

```powershell
node "$skill/scripts/verify-package.mjs" $archive --installed $textOnlyRoot --absent '@napi-rs/canvas' --absent image-size
```

`--absent` 使用从入口创建的 `require.resolve`，适合上述可选包。对 ESM 条件导出、加载钩子或宿主注入依赖，还要通过真实导入路径验证。不要为测试卸载用户项目依赖。

## 3. 服务器验证与切换

1. 确认目标实例、服务用户、Node 版本、启动命令、当前配置入口和回退版本。检查真实插件树是否使用包名、工作区链接或版本目录下的 file URL。确认 QQ 是否在线，需扫码时按[联调步骤](image-delivery.md)处理。避免输出整份配置、日志或 base64。
2. 传输已验归档到新目录，核对本地和远端 SHA-256。使用目标平台依赖，尤其是原生绘图库和中文字体。以实际服务用户在独立环境验证 API、文字、图片和关键异常。检查缺失指标、长标签和实际生成的图片。统计类查询对照同一天和同一分段。
3. 切换前备份目标配置，保护权限。重新确认预期旧入口唯一且未被并发修改，仅替换该条目，保留插件 ID、触发规则和用户配置。按实例支持的方式重载或重启。失败时先确认没有其他新改动，再恢复原入口并复验，保留失败原因。不要覆盖用户在控制台期间保存的其他配置。
4. 记录本次启动时间，核对新进程、加载日志、活动插件及入口和关键模块哈希。区分历史报错和本次错误。服务 active、容器 Up、端口可达、QQ 在线、事件已接入是不同证据。若约定真实投递，按授权目标检查回执和回读。若故障涉及入站，必须另查真实事件到指令的路径。
5. 只要要求的实机验证未完成，就不发布。代码、配置默认值或归档内容有变化时，重新打包并验证受影响路径。说明已验证与未验证的部分。

远程控制台优先使用回环监听和 SSH 隧道。如 `ssh -N -o ExitOnForwardFailure=yes -L 127.0.0.1:15028:127.0.0.1:5028 HOST_ALIAS`，端口和别名由实际实例决定。代开 WebUI 时使用当前实例的授权登录方式，避免把令牌写入命令行、聊天或日志。实测前端读取 `?token=` 后可清除参数，用页面账号状态确认登录。HTTP 200 只能说明页面可访问。

Windows 经 SSH 传多行脚本时注意 PowerShell 管道可能重新附加 CRLF，出现“文件名末尾多出回车”时检查远端接收的字节。优先上传已检查的 UTF-8 无 BOM、LF 脚本。二进制包用文件传输，不经文本管道。

## 4. 只发布已验包

- 已授权发布时确认目标 registry 和当前身份。遇到 401，先排除 registry 错误，再按本次凭据授权处理。限某次版本的密钥授权不能延用。不要输出密钥、把令牌放进参数或写入仓库。需要临时 npm 配置时仅保留指向专用环境变量的占位符，并把认证限定到目标 registry，结束时清理。
- 确认提交对应验收过的源码。按约定推送 Git 分支。发布时传入上面保存的绝对路径 `npm publish "$archive" --registry=https://registry.npmjs.org/`，按项目调整 registry、access 与 tag。用相对路径时带 `./`，裸写 `dist/文件名.tgz` 曾被解析为 GitHub 引用。不要在发布时从源码重打包。
- 检查指定版本、目标标签以及 `dist.integrity`。若 npm 已受理但读到旧版本或下载暂时 404，检查 `Age` 和 `Cache-Control`，按缓存时间有限等待。查询参数仅用于诊断，最终用普通 npm 下载。不因短时缓存重发。超时后报告已受理、仍待核验的内容。
- 以下示例使用默认官方 registry 和 `latest`。改用其他发布渠道时相应替换。把下载目录与候选目录分开，不允许同名回下载覆盖已验包。

```powershell
$registry = 'https://registry.npmjs.org/'
$pkg = Get-Content -Raw -Encoding utf8 package.json | ConvertFrom-Json
$download = (New-Item -ItemType Directory -Path (Join-Path $work 'download')).FullName
$opts = @("--registry=$registry", "--cache=$download/cache", '--prefer-online', '--ignore-scripts')
$meta = npm view "$($pkg.name)@latest" version dist.integrity --json @opts | ConvertFrom-Json
if ($LASTEXITCODE -or $meta.version -ne $pkg.version -or !$meta.'dist.integrity') { throw 'registry not verified' }
npm pack "$($pkg.name)@$($pkg.version)" --pack-destination $download @opts
if ($LASTEXITCODE) { throw 'download failed' }
$copy = @(Get-ChildItem -LiteralPath $download -File -Filter '*.tgz')
if ($copy.Count -ne 1) { throw 'expected one download' }
node "$skill/scripts/verify-package.mjs" $archive --download $copy[0].FullName --integrity $meta.'dist.integrity'
if ($LASTEXITCODE) { throw 'download mismatch' }
```

交付时分别说明提交、包版本和校验结果、服务器实际加载版本、实测目标范围、未覆盖项与升级方式。不要将服务器回读表述为用户手机已确认显示。
