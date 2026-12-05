# ORIN Mac 本机安装包

双击解压后的 `安装并启动 ORIN.command`。首次运行会通过 Homebrew 安装 Node.js 22、Python 3.12、FFmpeg、yt-dlp，安装本仓库的程序和 Python 依赖，随后启动本机 ORIN 并打开浏览器。macOS 可能要求管理员密码、开发者工具安装或确认打开未签名脚本；这些系统步骤仍需用户操作。之后双击 `~/Applications/ORIN Workbench/启动 ORIN.command` 即可启动。关闭其终端窗口会停止本机服务。

安装位置是 `~/Applications/ORIN Workbench`；个人数据位于 `~/Library/Application Support/ORIN Workbench/data`。更新程序时，旧程序会保留为带时间戳的备份；个人数据目录不会被覆盖。通用安装包只含 Git 跟踪的程序文件和可选的 Piper 配音模型，不含个人数据库、刷新令牌或真实 OAuth 配置。管理员也可为自己制作私人安装包，把迁移归档和旧版网页 OAuth 客户端配置一起放入 ZIP；这种包只能私下传给本人，绝不能提交到 Git 或发给其他使用者。

若要迁移已有数据，先将私人 `orin-personal-migration-*.tar.gz` 放在安装文件旁边再双击，或把该压缩包作为第一个参数传入。安装器只接受一个迁移包，并且只恢复到**尚不存在**的数据目录；若这台 Mac 已有数据，它会停止并保留原目录。不要把私人迁移包发给其他使用者。已经安装后需要迁移时，先备份并核对 Mac 现有数据，再按照 `scripts/restore-personal-migration.js` 的说明选择新的空目录。

若项目方提供 `youtube-desktop-client.json`，将它放在安装文件旁边。安装器会将其放入本机私有配置目录；普通用户随后在 ORIN 中分别点击 YouTube 授权。没有此文件时 ORIN 仍可启动，但 YouTube 授权会显示未配置。个人 Google 授权令牌不能放进通用安装包。

从旧电脑迁移已有 YouTube 授权时，私人安装包也可在安装文件旁放 `youtube-web-client.json`。安装器会复制到本机私有配置目录，供旧刷新令牌继续匹配；若 Google 已撤销授权，仍需在新 Mac 重新授权。

私人安装包可附带选定的 Piper `.onnx` 和 `.onnx.json` 模型。构建命令：

```text
python scripts/build-mac-installer.py ORIN-Mac-Installer.zip <已有配音模型目录>
```

不传模型目录会生成较小的程序包，但视频配音功能将保持不可用，直到安装相应模型。本安装包不包含大型个人声音克隆模型或任何付费 AI 服务密钥；这些能力应在本机单独启用并验收。由于当前构建机是 Windows，实际 macOS 安装、Google 授权及视频渲染尚需在目标 Mac 验证。
