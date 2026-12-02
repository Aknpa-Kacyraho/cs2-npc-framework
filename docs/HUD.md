# HUD（CustomHudLayout）

## 1. 能力边界

CS2 的正式自定义 HUD 只有 `custom_hud_layout` 一条路：

- 一个 `.vxml`（panorama layout）
- 一个 `.vcss`（样式）
- vmap 里一个 `custom_hud_layout` 实体，`layout` 指向 `panorama/layout/custom_game/xxx.vxml`
- `resourcecompiler -i xxx.xml` / `-i xxx.css` 编译出 `.vxml_c` / `.vcss_c`

不支持：

- 客户端脚本 / 动态事件绑定
- 任意布局（只支持 Panel/Label/Image/Button + CSS）
- `Instance.DebugScreenText` 只在开发环境可见，正式游戏不可用

## 2. 信息层级（推荐）

参考评审意见，把 HUD 控制在三层，不要做仪表盘：

### 第一层：常驻状态（角落，小字）

```text
FIELD SUPPORT
ACTIVE
```

只在状态变化时更新，不每 tick 刷新。

### 第二层：事件提示（屏幕上方，短暂）

```text
SUPPORT EVENT
全员补给已开启
```

事件触发时显示，几秒后隐藏（用 CSS class 切换，不是计时器）。

### 第三层：设施说明（首次接近时）

```text
FIELD OBJECT
补给设施：提供一次补给
```

首次靠近时出现一次，不重复。

## 3. 更新频率

| 信息 | 更新时机 |
|---|---|
| 补给站状态 | `OnRoundStart`、状态变化 |
| 事件提示 | 事件触发时 |
| 设施说明 | 首次接近 |
| 回合结束 | 隐藏 |

不要每 tick 调用 `SetDialogVariableString`，会刷爆。

## 4. 示例

`src/ui/supply_hud.vxml` + `src/ui/supply_hud.vcss` 是最小示例：

- 屏幕上方一个 Panel
- 四行 Label：标题 / 补给站 / 提示 / 掩体
- 纯静态文本，不依赖变量

如果要动态文本，用 `SetDialogVariableString(panelId, varName, value)`，但注意：
- 全局变量和单人变量要分开；
- 不要把它当聊天框。

## 5. 编译

```powershell
$rc = "$cs2\game\bin\win64\resourcecompiler.exe"
& $rc -i "panorama/layout/custom_game/supply_hud.xml"
& $rc -i "panorama/styles/custom_game/supply_hud.css"
```

编译产物在 `game/csgo_addons/<addon>/panorama/...`，打包时 `publish_rules.txt` 要包含 `panorama`。

## 6. 已知问题

- 本机实测 `custom_hud_layout` 打包后在游戏里没有显示；实体和 `.vxml_c` 都在包里。
- 原因未定位：可能是 `layout` 路径、panorama 加载时机、或工坊 addon 的 panorama 目录没有被正确挂载。
- 如果继续做 HUD，下一步是：先用本地 loose addon（不走工坊）验证 `custom_hud_layout` 能否显示，再排查工坊路径。
