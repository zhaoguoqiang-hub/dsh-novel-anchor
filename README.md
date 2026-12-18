# 锚点 · DSH 插件

从 0 重写的 DSH 面板，做一条完整的写作链：

## 安装前置条件（必须先做）

**插件是客户端壳，Web 服务是唯一后端。使用插件前必须先启动 Web 服务。**

```bash
cd /path/to/aeocc
npm start
```

确认服务已起来：

```bash
curl http://127.0.0.1:3000/healthz
# 返回 200
```

然后再重载 DSH 插件/面板。站点地址默认是 `http://127.0.0.1:3000`；如果 Web 服务跑在别处，用 `ANCHOR_SITE_ORIGIN` 指过去，并确保该地址可访问。

如果 Web 没启动，插件会出现：

- 面板提示「锚点 Web 服务没有启动。请先在终端运行 npm start，再点刷新。」
- API 代理返回 `502`
- 作品 iframe 打不开

这不是插件安装失败，是后端没有启动。

1. 判断登录态；未登录时在面板内用邮箱验证码登录（代理转发 Set-Cookie），不依赖外部浏览器 cookie。
2. 作品详情：面板内嵌 Web 作品页（`?embed=1`），用 `postMessage` 把现有会话 token 交给 iframe；插件不再复制一套工作台。
3. 作品里的正文、大纲、人物、伏笔、素材、设定、审稿和排版都只有 Web 一份实现。
4. 用公开设定包开一本新书（`newWork: true`），随后进入同一个 Web 作品页。

## 全站菜单

插件面板内现在复用网页端的主菜单结构：

- 首页
- 逛逛：题材馆、素材卡
- 设定：题材、世界、人物、写法
- 我的：我的作品、我的素材、我的收藏
- 更多：关于、设置（不同步「接入 Agent」「更新日志」）

公开页不需要登录；用包开书、查看素材/收藏、账号设置时才需要登录。作品页走 Web iframe 单源，网页端后续改动会自动进入插件。

素材卡/设定包详情也在插件内用 `embed=1` iframe 打开，不再跳新窗口；详情页默认是阅读态，需要加入设定集/收藏等写入动作时，用详情右上角的「新窗口打开」回站点操作。

「我的作品」支持在插件内新建作品、打开作品；只有登录、素材管理、收藏管理、账号设置、内容授权，以及详情页的「新窗口打开」仍回站点。

## 代理

- `/anchor-panel/api/*` -> 站点 `/api/*`
- `/anchor-panel/library` -> 站点 `/library?embed=1`

作品页 iframe 仍使用站点的作品接口：

- `/me/works/:id?embed=1&channel=…` 打开 Web 作品页
- Web 发 `anchor:ready`，插件回 `anchor:session`
- Web 把 token 存 `sessionStorage`，之后所有 `getJSON` 带 `x-aeocc-session`

插件里旧的 `WorkView` / `Workbench` 已不再路由，待做死代码清理。

站点地址默认 `http://127.0.0.1:3000`，可用 `ANCHOR_SITE_ORIGIN` 覆盖。

## 边界

插件不存数据、不缓存稿件、不直接调模型。所有写入都走站点 API；登录令牌由插件存在 localStorage，作为 `x-aeocc-session` 交给宿主代理，再原样带给站点。
