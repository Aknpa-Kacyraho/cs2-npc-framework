# HUD 模块

**状态：已实现，实验阶段，尚未发布。** API 版本 `1`。

这个模块负责**屏幕上的自定义面板**：状态条、计数器、波次提示、简单的可点击菜单。

它不负责游戏自带的 HUD（血量、金钱、雷达），也不做网页式布局。

| 能做 | 不能做 |
|---|---|
| 自定义面板 / 文本 / 图片 / 按钮 | 改血量、金钱、雷达这些原生 HUD |
| 服务器驱动文本更新 | 客户端脚本、事件绑定 |
| class 切换显隐 / 高亮 | flexbox、`display`、`rgba()`、动画曲线 |
| 点击回调（有限） | 任意 HTML / 自由布局 |

## 三个必要条件（缺一不可）

这是踩了一整天才确认的：HUD 要显示，下面三件事必须同时成立。

### 1. 布局文件放在 addon 里，并且**编译过**

```text
panorama/layout/custom_game/<name>.vxml      ← 源文件，扩展名必须是 .vxml
panorama/styles/custom_game/<name>.css       ← 样式
```

编译后：

```text
panorama/layout/custom_game/<name>.vxml_c
panorama/styles/custom_game/<name>.vcss_c
```

`resourcecompiler` 只认 `.vxml`。给 `.xml` 会报 `0 compiled, 1 failed`，
而且失败信息藏在日志里，很容易误以为「放进 addon 就行」。

编译命令（输出落在 `game/csgo_addons/<addon>/panorama/`，要自己复制回来）：

```powershell
& "$Cs2\game\bin\win64\resourcecompiler.exe" `
    -i "<addon>\panorama\layout\custom_game\npc_hud.vxml" `
    -game "$Cs2\game\csgo" -nop4
```

### 2. 地图里有一个 `custom_hud_layout` 实体

只放文件不够。地图 vmap 里必须有实体：

```text
classname: custom_hud_layout
targetname: npc_hud_controller
layout:     panorama/layout/custom_game/npc_hud.vxml
```

生成方式见 `examples/basic-hud/make_vmap.py`。

### 3. addon 的打包规则包含 `panorama`

`gameinfo.gi` 的 `VpkDirectories` 和 `publish_rules.txt` 都要放行，
否则文件留在磁盘上、进不了工坊包，游戏加载时只会报 `File not found`。

## 注册布局

```js
hudRegisterLayout("main", {
    entity: "npc_hud_controller",          // 地图里的实体名
    fields: { line1: "hud_line1" },        // 逻辑名 -> Label 的 id
    panels: { box: "hud_box" },            // 逻辑名 -> Panel 的 id
    hiddenClass: "Hidden",                 // 可选，默认 Hidden
});
```

`fields` / `panels` 是给你自己用的别名。布局改了 id，只改这里，调用方不用动。

## 写文本

```js
hudText("main", "line1", "players: 4");
hudTexts("main", { line1: "players: 4", line2: "t=42s" });
```

布局里对应：

```xml
<Label id="hud_line1" text="{s:line1}" />
```

**规则**：带 `{s:name}` 的 Label **必须有自己的 `id`**，变量设在这个 Label 上。
设在祖先 Panel 上不会生效 —— 这也是实测踩出来的。

### `field` 的两种用法

`field` 可以是**逻辑名**（走 `layout.fields` 映射），也可以**直接是 Label id**：

```js
hudRegisterLayout("main", { fields: { line1: "hud_line1" } });

hudText("main", "line1", "...");      // 映射到 hud_line1
hudText("main", "hud_line1", "...");  // 直接用 id
```

两种都合法。「未注册」不等于「不存在」：框架看不到 Panorama XML，
无法判断 Label 是否真的存在。以后要做严格校验就另外加字段注册检查，
不要改这个 fallback 语义。
设在祖先 Panel 上不会生效 —— 这也是实测踩出来的。

相同值重复写会被跳过（模块内部缓存），不需要自己节流。

## 显隐和 class

```js
hudVisible("main", "box", false);              // 加 .Hidden
hudClass("main", "box", "Warning", true);      // 任意 class
```

CSS：

```css
.Hidden { opacity: 0; }
.Warning { border: 2px solid #ff4040; }
```

**不要用 `display: none`**，Panorama 会把它丢掉。用 `opacity`。

## 打开菜单：按 H 还是聊天命令

**v1 的默认交互是「玩家主动打开」，不再自动抢鼠标。**

cs_script 没有键盘事件 API，所以「按 H」只能绕道：

| 方案 | 状态 | 说明 |
|---|---|---|
| 聊天命令 `!framework_hud` | ✅ Stable | 依赖 `OnPlayerChat`，实测可用 |
| 客户端 bind + 按键 | ⚠️ Experimental | 依赖 `Instance.ClientCommand`，本机 listen server 未验证成功 |
| 地图触发器 | — | 由地图自己决定，框架不提供 |

聊天命令的代价：聊天栏会出现这条命令（玩家自己发的）。无法静默，引擎没给拦截口。

```js
hudToggleOnChat({
    command: "!framework_hud",   // 精确匹配，!framework_hudX 不会触发
    layout: "main",
    panel: "box",
    timeout: 15,                 // 超时自动关闭
});
```

命令名带 `!` 前缀和框架命名空间，避免和地图/插件的聊天命令撞车。

### 菜单的完整生命周期

```text
CLOSED
  └─ 玩家输入命令 / 点击 → OPEN（显示面板 + 捕获鼠标）

OPEN
  ├─ 点击任意按钮     → CLOSED
  ├─ 再次输入命令     → CLOSED
  ├─ 超时（默认 15s） → CLOSED
  ├─ 玩家断线         → CLOSED
  └─ 回合结束         → CLOSED
```

所有关闭路径都走 `hudClose`，幂等释放输入捕获。
超时检查需要调用方在自己的 think 里调 `hudTick()` —— 模块不抢 tick 所有权。

```js
Instance.SetThink(() => {
    hudTick();                          // 处理超时
    Instance.SetNextThink(Instance.GetGameTime() + 0.25);
});
```

### 三层职责

| 层 | 职责 | 稳定度 |
|---|---|---|
| HUD Renderer | `hudText` / `hudTexts` / `hudClass` 显示 | Stable |
| HUD Input | `hudOpen` / `hudClose` / `hudVisible` 捕获与释放 | Stable |
| HUD Activation | `hudToggleOnChat` / `hudBindKeyExperimental` 怎么打开 | 前者 Stable，后者 Experimental |

`hudOpen(layout, playerSlot, panel, options)` 是唯一入口。
不管玩家是通过聊天、键盘还是地图触发器打开的，最后都调它 ——
以后找到可靠的键盘方案，HUD 核心不用改。

| 参数 | 默认 | 说明 |
|---|---|---|
| `panel` | `"box"` | 要显示的 panel 的逻辑名 |
| `options.capture` | `true` | `false` = 不抢鼠标，用于通知类面板 |
| `options.timeout` | 15 | 秒，超时由 `hudTick()` 关闭 |

通知用法：

```js
hudText("main", "message", "Target eliminated");
hudOpen("main", slot, "toast", { capture: false, timeout: 3 });
```

新通知覆盖旧的：再次 `hudOpen` 会重置计时，不需要自己维护队列。

## 点击

```js
hudOnClick((e) => {
    Console.Log("clicked " + e.buttonId);
    hudClose("main", e.player.GetPlayerSlot());   // 点完关掉
});
```

模块内部只注册一次 `OnCustomHudClicked`，再转发给所有回调 ——
和伤害钩子一样，同一个事件注册多个回调只有第一个会跑。

实测日志：

```text
[demo] click slot=0 button=btn_b
[hud] close main slot 0
```

### 实验性：客户端绑键

```js
hudBindKeyExperimental(playerSlot, "h", "!framework_hud");
```

它会发 `Instance.ClientCommand(slot, 'bind h "say !framework_hud"')`。

**未验证**：本机 listen server 的本地玩家上，`ClientCommand` 没有产生预期的聊天事件。
可能是 host 玩家的特例，也可能 `ClientCommand` 有白名单。
远程客户端（真实工坊场景）没有证据。不要依赖它。

## 布局写法（Panorama 不是网页）

| 网页写法 | Panorama 写法 |
|---|---|
| `display: flex; flex-direction: column` | `flow-children: down` |
| `rgba(0,0,0,0.5)` | `#00000080`（8 位 hex） |
| `position: absolute; left: 24px` | `position: 24px 24px 0px` |
| `margin: 0 auto` | `horizontal-align: center`（见下方限制） |
| `calc()` | 不支持 |

已经实测的坑：

| 坑 | 现象 | 解决 |
|---|---|---|
| 根 panel 带 `id` | 编译报 `Found root panel with 'id' attribute` | `<root>` 里第一个 Panel 只写 `class` |
| `.xml` 源文件 | `0 compiled, 1 failed` | 源文件用 `.vxml` |
| 只放 `.xml` 不编译 | `Failed loading resource "...vxml_c"` | 必须编译出 `_c` |
| `{s:name}` 设在父 Panel | 文本一直是空 | 设在 Label 自己的 id 上 |
| `horizontal-align` 不生效 | 面板总是贴左上角 | 根容器没有可用宽高，改用 `position` 固定坐标 |
| `SetThink` 后不排 `SetNextThink` | tick 只跑一次，文本不更新 | 回调里重新 `SetNextThink` |
| 全局 `Hidden` + per-player `false` | 面板仍然不显示 | 打开时同时设全局 class（`hudOpen` 已这么做） |
| 玩家死亡/观战中 | 面板不渲染 | 正常行为，测试时确保存活 |
| `SetDialogVariableString` 变量名写错 | 静默失败，文本为空 | 变量名必须和 `{s:name}` 一致 |
| `ClientCommand` 绑键 | 本机 listen server 无效果 | 已知限制，不要依赖 |

## 游戏自带的状态类

布局的祖先面板会自动带上这些 class，可以直接用来隐藏自己的 HUD：

```css
.HUD_WINPANEL_VISIBLE .HudBox,
.HUD_SCOREBOARD_VISIBLE .HudBox,
.HUD_ENDOFMATCH_VISIBLE .HudBox {
    opacity: 0;
}
```

完整列表：`HUD_TEAMINTRO_VISIBLE`、`HUD_BUYMENU_VISIBLE`、`HUD_SCOREBOARD_VISIBLE`、
`HUD_WINPANEL_VISIBLE`、`HUD_ENDOFMATCH_VISIBLE`、`HUD_TEAMMENU_VISIBLE`、`HUD_CHAT_VISIBLE`。

## 能力边界

| 能力 | v1 |
|---|---|
| Panel / Label / Image / Button | ✅ |
| `id` / `class` / `hittest` | ✅ |
| Label `text`（`{s:name}`） | ✅ |
| Image `src` | ⚠️ 静态可用，运行时改图未验证 |
| 服务器改文本 / class | ✅ |
| 聊天命令打开菜单 | ✅ Stable |
| 菜单超时 / 回合结束 / 断线释放 | ✅ |
| 点击回调 + 输入捕获 | ✅ 单客户端验证；多客户端隔离未验证 |
| 客户端绑键（按 H） | ⚠️ Experimental，本机未验证成功 |
| 阻止聊天命令广播 | ❌ 引擎没提供 |
| 客户端脚本 / 动画 / 布局重排 | ❌ 不支持 |
| 改原生 HUD | ❌ 不支持 |

## 和 NPC / Weapon 的关系

**没有代码依赖**：

```text
dist/hud_core.vjs       18KB   不引用 npc_ / weapon_ 任何符号
dist/npc_core.vjs       41KB
dist/weapon_core.vjs    9KB
```

可以单独用，也可以和 NPC 一起用（NPC 打状态，HUD 显示）。
HUD 注册 `OnCustomHudClicked` / `OnPlayerChat` / `OnRoundEnd` / `OnPlayerDisconnect`，
都是「单回调」语义 —— 同时加载多个模块时，由 Mod 自己转发事件。

## 示例

```text
examples/basic-hud/
├── src/demo.vjs                用 hud_core 显示存活人数和时间
├── panorama/.../npc_hud.vxml   布局（含 A/B 两个按钮）
├── panorama/.../npc_hud.css    样式
├── make_vmap.py                生成带 custom_hud_layout 实体的 vmap
└── build.ps1                   编译脚本 + 布局 + 地图
```

实机结果：

```text
NPC FRAMEWORK
players: 5
t=83s
```
