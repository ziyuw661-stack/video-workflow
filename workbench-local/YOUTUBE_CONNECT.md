# 在 ORIN 账号管理连接 YouTube

成员使用自己的 ORIN 账号登录。在「账号与数据 → 账号管理 → 新增账号」点「连接 YouTube」，前往 Google 选择频道，返回 ORIN 确认频道后保存。ORIN 自动填写频道资料并启用基础数据同步。绑定多个频道时逐个重复此流程。老账号可以继续从「管理 YouTube → 授权读取与上传」连接。

「粘贴主页链接」支持 YouTube、TikTok、Instagram 和 Facebook。YouTube 的频道 ID 链接可订阅近期公开视频。其他支持的主页链接可以先建档，运营数据可从原有的数据导入入口补充。

## 每台电脑本机运行

项目所有者在 Google Cloud 项目中启用 YouTube Data API v3，配置授权同意页，并创建一次类型为「桌面应用」的 OAuth 客户端。测试模式需把实际授权人的 Google 账号列为测试用户；否则应按 Google 要求完成发布。将下载的 JSON 复制到每台电脑的 `.video-private/youtube-desktop-client.json`，或设置 `WORKBENCH_YOUTUBE_DESKTOP_CLIENT` 为该文件的绝对路径。配置文件包含 `installed` 节；不用为每台电脑单独登记 `127.0.0.1` 的端口。

每位用户在自己的 ORIN 上点击「连接 YouTube」，选择自己的频道并同意授权；需要 Analytics 时再单独点击授权 Analytics。令牌只保存在当前电脑、当前 ORIN 成员的私有目录中。换电脑后如未迁移令牌，可在新电脑重新授权。仅复制 Git 仓库不会复制个人账号、视频或令牌。

桌面 OAuth 客户端属于公开客户端，无法像服务端密钥那样保密；ORIN 仍将配置文件放在本机私有目录，防止与个人数据一起误提交。Google 官方要求桌面客户端使用 PKCE，本流程已使用 S256。其他人没有你的 Google 同意和个人刷新令牌，不能读取你的频道数据。

## 集中式服务部署者设置

1. 在 Google Cloud 启用 YouTube Data API v3，配置授权同意页及所需范围。测试模式下把参与测试的 Google 账号列入测试用户。
2. 创建类型为「Web 应用」的 OAuth 客户端。将 ORIN 的完整回调地址加入「已获授权的重定向 URI」。本机示例为 http://127.0.0.1:3015/api/youtube/connect/callback。团队版使用实际部署的 HTTPS 域名和同一路径。Google 会精确匹配协议、主机、端口和路径。
3. 下载更新后的 Web 客户端 JSON，在主机私下存为 workbench-local/.video-private/youtube-web-client.json，也可用环境变量 WORKBENCH_YOUTUBE_WEB_CLIENT 指定文件。文件包含 web 节及重定向地址，部署者保管它。成员不需要拿到客户端密钥或运行命令。

团队版使用长期域名时，回调地址可以一直复用。临时隧道换地址后，旧回调停止适用，需要登记新地址并更新部署文件。每位成员的刷新令牌和频道绑定仍存放在各自工作区。

## 私享验收

选定测试频道和成片，审核锁定后，在「安排 YouTube 上传」选择「立即上传」及「私享」。ORIN 收到并处理视频 ID 后可查询 YouTube 的真实可见性。用「核实 YouTube 状态」或 YouTube Studio 核对私享状态。私享流程不设置 publishAt。

自动测试覆盖两个模拟频道的分开绑定、同账号频道匹配、成员间回调隔离、一次性 OAuth 状态及仅私享请求。真实 Google 授权与真实私享上传的前提是运行环境已配置可用 Web OAuth 客户端、账号本人同意，并已确认测试频道及成片。

[Google 桌面 OAuth 配置](https://developers.google.com/identity/protocols/oauth2/native-app) · [Google 网页 OAuth 配置](https://developers.google.com/identity/protocols/oauth2/web-server) · [YouTube 频道核验](https://developers.google.com/youtube/data/reference/rest/v3/channels/list)
