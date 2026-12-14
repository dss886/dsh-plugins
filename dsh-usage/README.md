# @dss886/dsh-usage

DeepSeek 用量卡片，挂在左侧边栏最底部、**设置按钮上方**（槽位 `sidebar.footer.action`）。
卡片只有一行余额；点击后弹出一个浮窗显示更多信息。

余额有两个来源，**配置了 `DEEPSEEK_API_KEY` 就用 Key，否则用已登录的 DeepSeek 账号**
（详见[数据来源](#数据来源)）。所以只登录了 DeepSeek 账号、没配 API Key 也照常显示。

卡片文案按赠送余额状态切换：

| 情况 | 卡片显示 | 悬浮提示 / 浮窗标题 |
| --- | --- | --- |
| 赠送余额为 0 | `¥18.37` | `余额 - ¥18.37` |
| 赠送余额 > 0 | `¥18.37 / ¥5.00` | `充值 / 赠送余额 - ¥18.37 / ¥5.00` |

读不到余额时，卡片直接给原因：没有 Key 也没有账号服务 → `未配置 API Key`；
有账号服务但没登录 → `未登录`；Key 被拒绝 → `API Key 无效`；请求本身失败 → `读取失败`。

浮窗沿用 dsh 通用皮肤（menu 表面、r12 圆角、prominent 阴影、标题 + 分隔线 + 两列明细），并且：

- **浮窗标题 = 卡片余额**，点击标题在浏览器打开 <https://platform.deepseek.com/usage>
- **浮窗内容**：本日 Token 用量、本日缓存命中率、本日消耗估算
- 余额读取成功时，浮窗第一行是**余额来源**（`DeepSeek 账号` / `API Key`），
  用来解释标题里的数字来自哪个凭据；悬浮提示里也会带上来源
- 缓存命中率保留一位小数（`99.7%`），与会话底部统计浮窗的口径一致；取整会把
  99.74% 显示成 `100%`，看起来像"全部命中"
- 消耗估算为真实的 0 元时显示 `¥0.00`，只有 host 没有该字段时才显示 `—`
- 点击浮窗外部或按 Esc 关闭；浮窗通过 portal 挂到 `body`、用 `position: fixed`
  定位在触发器上方，因此不会被侧栏的 `overflow` 裁掉
- **浮窗宽度跟余额条一致**：展开侧栏时，打开浮窗会读取余额条的实际宽度和左右边界并对齐
  （打开期间窗口缩放、侧栏布局变化改了余额条宽度时也会继续跟随）；侧栏收成 56px
  轨道时没有余额条，沿用 `256px` 默认宽度。浮窗左缘跟着余额条的缩进（侧栏自带 8px
  内边距），右缘与顶部仍守住 `12px` 视口边距；窗口太窄时宽度按视口收窄，不会溢出。
  侧栏收展动画中余额条会临时很窄，此时浮窗宽度有 `180px` 下限，动画结束后再对齐回余额条
- 余额低于 ¥10 时，卡片与浮窗标题都用主题的错误色（浅色/深色各自跟随）

侧栏收成 56px 轨道时只显示一个 token 用量图标（沿用会话底部「token 用量」的数据库图标），
不再显示数字；余额挪进悬浮提示，点击同样弹出浮窗。

## 数据来源

| 指标 | 来源 |
| --- | --- |
| 余额 / 充值 / 赠送 | 已配置 `DEEPSEEK_API_KEY` 时走 `https://api.deepseek.com/user/balance`；否则走已登录 DeepSeek 账号的 `ctx.deepseekAccount.getBalance` |
| 本日 / 本月 Token、缓存命中率 | DSH 会话日志回放 + `session/event` 实时计量 |

### 余额：Key 只读 Key，没配 Key 才读账号

1. **配置了 `DEEPSEEK_API_KEY` 就只用 Key**：请求官方 `user/balance`，读数与旧版完全一致，
   也不会额外产生账号请求。Key 被拒绝（401/403）或接口失败时如实显示 `API Key 无效` /
   `读取失败`，**不会**悄悄换成账号余额 —— 否则会掩盖一把坏掉的 Key，甚至显示另一个账号的钱。
2. **没有 Key 才读账号**：`ctx.deepseekAccount.getBalance()` 的 `normal_wallets` 合计为充值余额、
   `bonus_wallets` 合计为赠送余额，口径与平台账单一致。
3. 都读不到时，`balance.status` 说明原因：`missing-key`（这个 profile 没有账号服务也没有 Key）、
   `signed-out`（有账号服务但没登录）、`invalid-key`、`error` / `unreachable`。

账号服务是**可选依赖**（`ctx.get('deepseekAccount')`），所以插件在没有账号服务的 profile
里照常加载，只是退化到只看 API Key。

余额读数缓存 60 秒；账号的凭据记录一变（登录、切换账号、退出）就立刻清掉缓存，
下一次轮询（≤60s）换成新身份的读数，不会把旧账号的钱留到缓存过期。

账号请求需要带上调用方 UI 的身份（`x-client-version` / `x-client-locale` /
`x-client-timezone-offset`）。版本优先取 Web boot 图里的 release 版本（与页面拿到的
`DSH_CLIENT_VERSION` 同源），取不到再读 `$DSH_INSTALL_DIR/package.json`，仍失败才退化成
`0.0.0`；语言固定 `zh-CN`（服务会归一成 `zh_CN`）；时区按请求时的
`getTimezoneOffset()` 实时计算。

### Token：日志回放 + 实时计量

1. **回放**：`$DSH_HOME/sessions/*/*/session.v3.jsonl.zstd` 里每个
   `assistant/message` 都带 `time` 与 `usage`，按自然日回放即可补齐插件启用前的历史。
   日志是逐帧追加的 zstd，Node 的同步解码器只解第一帧，所以按 magic 切帧逐个解。
   已处理文件的**大小**作为标记，日志增长时才重读。
2. **实时**：host 侧监听 `session/event`，把每次模型调用的 usage 累加进当天的桶。

两者按「同一天取较大值」合并（都是只增的累计量），并用 `session:seq` 去重，
所以回放与实时不会重复计数。

口径仅覆盖**这台机器上的 Harness 调用**；网页版、其他客户端、其他机器的用量不在其中。

## 结构与接口

| 文件 | 作用 |
| --- | --- |
| `package.json` | 包清单：`dsh.bundle.patch` 指向组合补丁，`dsh.client` 声明浏览器半边 |
| `cordis.patch.yml` | 把本包作为一行 `insert` 挂进 profile |
| `index.js` | host 半边：状态存储、日志回放、余额抓取、价格估算、一条回环路由 |
| `client.js` | client 半边：`sidebar.footer.action` 里的卡片与浮窗组件 |

| 方法 | 路径 | 作用 |
| --- | --- | --- |
| `GET` | `/dss886-dsh-usage/api/usage?force=1` | 余额 + 本日/本月 Token 与命中率（含更多派生维度） |

路由仅接受回环地址与同源请求（校验 `remoteAddress`、`Host`、`Origin`、
`Sec-Fetch-Site`）。没有写入型路由，插件不接收任何凭据输入。

## 改样式

`client.js` 顶部的 `STYLESHEET` 是一整段可读的 CSS，按阅读顺序分段并带注释：

| 选择器 | 控制的东西 |
| --- | --- |
| `.dss886-dsh-usage-card` | 卡片本体：边框、圆角、内边距、底色 |
| `.dss886-dsh-usage-card:hover` | hover / 展开时的底色 |
| `.dss886-dsh-usage-card-label` | 左侧标题（`余额` / `充值 / 赠送余额`） |
| `.dss886-dsh-usage-card-value` | 右侧金额 |
| `.dss886-dsh-usage-card[data-low='true']` | 低余额变红（标题与金额一起继承） |
| `.dss886-dsh-usage-panel` | 浮窗表面：宽度、内边距、圆角、阴影、字号 |
| `.dss886-dsh-usage-title` / `-rule` / `-details` | 浮窗内部：标题行、分隔线、两列明细 |
| `.dss886-dsh-usage-rail-*` | 侧栏收起成 56px 轨道时的降级样式 |

两条约定让 CSS 与逻辑解耦：

1. **颜色一律用主题 token**（`--dsw-alias-*`，alias 层本身已同时定义浅色/深色），
   每个 token 后面跟一个字面量兜底；改主题时不需要动这个文件。
2. **布局值不来自 JavaScript**。状态差异通过 `data-low="true"` 这类 data attribute
   落到 CSS 选择器上；唯一的例外是浮窗的 `left/top/width` —— 位置和跟余额条
   对齐的宽度只能在运行时测量。

## 状态文件

`$DSH_HOME/storages/dss886-dsh-usage-meter.json`：按自然日分桶
（`hitOff/hitPeak/missOff/missPeak/outOff/outPeak/calls` + 每模型子桶），
另有 `logs` 记录已回放日志的大小。保留 92 天，`version: 2`
（v1 的 `i/c/o` 会按低谷价迁移）。

文件在**首次请求**时异步读入，读取窗口内到达的事件先记进内存 `pending`，
再与读到的状态合并，因此不会因为读取竞态丢数；首次请求同时完成日志回放
（本机 7 个会话、约 4MB 日志实测 ~200–300ms）。

## 本日消耗估算口径

价目表直接使用官方中文页
<https://api-docs.deepseek.com/zh-cn/quick_start/pricing>（元/百万 tokens）：

| 模型 | 缓存命中输入 | 缓存未命中输入 | 输出 |
| --- | --- | --- | --- |
| `deepseek-flash` | 0.02 / 0.04 | 1 / 2 | 4 / 8 |
| `deepseek-v4-pro` | 0.15 / 0.3 | 4.5 / 9 | 13.5 / 27 |

（每格为 **空闲时段 / 高峰时段**，高峰价恰为空闲价的 2 倍。）

- **高峰时段按北京时间判定**：周一至周五 **09:00–12:00、14:00–18:00**
  （即 UTC 01:00–04:00、06:00–10:00）。本插件余额（`api.deepseek.com` 也返回 CNY）、
  估算、可用天数全部使用人民币进行计算。
- **中国法定节假日不计入高峰**，官方表里的例外没有建模，节假日的估算偏高。
- 平台账单（`usage/cost`）才是权威花费。

## 安装

```
plugin_manager install_bundle target=/Users/dss886/Workspace/FE/dsh-plugins/dsh-usage
```

本包以 `link:` 方式装进 `web` profile（`~/.dsh/profiles/web`）。`client.js` 改动会被
客户端按内容+修改时间生成的版本号自动加载；`index.js`（host 半边）改动后需要
重启 DSH 进程，因为 Node 的 ESM 缓存按文件 URL 生效。
