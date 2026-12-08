# @dss886/dsh-style

以 Cordis profile bundle 形式安装的 DSH Web UI 全局样式微调插件：

1. 悬停背景渐变优化
2. 固定对话宽度优化

## 1. 悬停背景渐变优化

所有在悬停时改变背景色的元素，现在从“瞬间跳变”变为渐变过渡：

```css
transition: background 0.15s ease;
```

覆盖范围包括各类按钮（`Button` 的 toolbar/ghost/outline/primary 变体）、菜单与选择器条目、会话/项目/工作区行、标签页、树节点、折叠行，以及所有弹出层触发器——只有一条规则，且选择器只依赖语义，不依赖会被哈希的 class 名。

## 2. 固定对话宽度优化（禁用拖拽）

DSH 的对话正文两侧各有一条可拖拽的宽度手柄（`[data-width-handle]`），拖动会把偏好写进 `localStorage['dsh.conversation.contentWidth']`。本插件把它变成只读：

1. `display: none !important` 隐藏两条手柄——`col-resize` 光标、悬停/拖拽光晕和拖拽命中区一起消失。
2. 在 `[data-conversation-content]` 上把 `--dsh-chat-user-width` 重置为 `initial`：

   ```css
   --dsh-chat-user-width: initial !important;
   ```

   `initial` 是自定义属性的 guaranteed-invalid 初值（当前 DSH 版本没有给这个属性设置 `initial-value`），因此 DSH 自己的 `var(--dsh-chat-user-width, clamp(…))` 会走 fallback，按“无偏好”公式计算当前版本认定的默认宽度。插件**不复制**任何像素下限或上限，DSH 将来调整默认宽度时这里不用跟着改。

**“固定”指的是不再接受拖拽，而不是写死一个像素值。** 与 DSH 默认行为一致，窗口宽度变化时正文仍按 DSH 自己的公式响应（当前安装的 0.2.2-rc.5 是列宽的 64%，夹在 680–920px；公式随 DSH 版本可能变化）。若想固定成某一个数值，把 `client.js` 里的那条声明改成字面量，例如：

```css
--dsh-chat-user-width: 920px !important;
```

边界与副作用：

- **不删除** `localStorage['dsh.conversation.contentWidth']`。禁用本插件后，之前拖出来的宽度会原样恢复。
- 只接管主对话的宽度轴。Subagent 侧边栏里的内嵌对话（`variant: 'embedded'`）本来就覆盖了 `--dsh-chat-content-width`，保持自身满宽，不受影响。
- 手柄隐藏后，DSH 的拖拽代码仍在运行（只是元素没有盒子、指针无法命中），不会报错，也不会残留全局监听器。

## 文件

| 文件 | 作用 |
| --- | --- |
| `client.js` | 插件的全部行为：生成样式表、挂载到 `<head>`、暴露 `window.__DSS886_DSH_STYLE__`，并在该行被禁用时把两者一并撤销。 |
| `index.js` | 空的 Host 半边——该行存在的意义是让 bundle 能被挂载和开关。 |
| `cordis.patch.yml` | 插入唯一的 `dss886-dsh-style` 行。 |
| `package.json` | 声明 `dsh.bundle.patch` 与 `dsh.client`（`platform: web`、`immediately: true`）。 |

## 调参

旋钮都是 `client.js` 顶部的常量：

- `TARGETS` —— 哪些元素算作“可悬停”。要扩展请加自己的 `[data-*]` 钩子，不要改用哈希 class 名，那些名字下次改版就会失效。
- `TRANSITION` —— 悬停声明本身。`background 0.15s ease` 会同时覆盖 `background-color`、`background-image` 与 `background-position`；若只想限制为纯色变化，改成 `background-color 0.15s ease`。
- `CONTENT_SELECTOR` / `WIDTH_HANDLE_SELECTOR` —— 宽度规则挂靠的 DOM 钩子，分别由 `dsh-client-ui-conversation` 的 `ConversationContent` 与 `ConversationWidthControls` 发布。二者都是 `data-*` 属性，不随 CSS Module 哈希变化。
- 宽度值本身不在常量里：`--dsh-chat-user-width: initial !important` 让 DSH 的 fallback 决定默认宽度。要钉死数值，直接把这条声明改成 `--dsh-chat-user-width: 920px !important`。

悬停规则里刻意带了 `!important`：像 `.primary:hover { … }` 这样自带 `transition` 简写的组件规则特异性更高，否则会直接重置掉这个过渡。在 `prefers-reduced-motion: reduce` 下，做法是把时长压到 `0.001ms` 而不是删除声明——因为空 `transition` 无法撤销带 `!important` 的声明。

宽度锁的两条规则也带 `!important`：手柄的隐藏要压过组件自身的 `display`；自定义属性的重置在 0.2.2 里靠“元素自身声明胜过从父元素继承”即可，在 0.2.3 里 DSH 改成把内联值写到手柄所属的 body 上，这时才是 `!important` 在起作用。两条规则都保留 `!important`，两种情况都稳。

## 验证是否生效

在已打开的应用控制台里执行：

```js
document.documentElement.dataset.dss886DshStyle          // "dss886-dsh-style"
document.getElementById('dss886-dsh-style').textContent  // 实际注入的 CSS
window.__DSS886_DSH_STYLE__.countTargets()               // 当前参与过渡的元素数量
window.__DSS886_DSH_STYLE__.read(document.querySelector('button')) // 解析后的 transition
window.__DSS886_DSH_STYLE__.countVisibleWidthHandles()   // 有盒子的拖拽手柄数；激活阶段应为 0
window.__DSS886_DSH_STYLE__.readContentWidth()           // 解析出的内容列宽(px)，如 920
```

肉眼验证：对话正文左右两侧不再出现 `col-resize` 光标，原手柄位置也无法拖动。要复现“旧偏好被忽略”：先临时禁用插件（或在安装前）拖出一个偏窄/偏宽的宽度，再重新启用插件并刷新，正文应回到默认宽度；控制台里 `localStorage['dsh.conversation.contentWidth']` 仍是旧值。

## 安装 / 移除

```js
plugin_manager({ action: 'install_bundle', target: '/Users/dss886/Workspace/FE/dsh-plugins/dsh-style' })
plugin_manager({ action: 'remove_bundle', target: '@dss886/dsh-style' })
```

替换已安装包的 JavaScript 后，先刷新页面；若页面仍在使用旧 bundle，重启 DSH 以加载新的模块代次。首次安装可通过 HMR 生效，另需刷新页面以拉取新的客户端模块。
