# Basic HUD — HUD 模块示例

用 `hud_core.vjs` 在屏幕上放一个面板，显示存活人数和游戏时间。

```text
NPC FRAMEWORK
players: 5
t=83s
```

## 为什么不能只放一个 xml 文件

HUD 要显示，三件事必须同时成立，缺一个就只看到空白、而且**没有报错**：

1. 布局编译成 `.vxml_c`（`resourcecompiler` 只认 `.vxml` 源文件）
2. 地图 vmap 里有 `custom_hud_layout` 实体，`layout` 指向 `.vxml`
3. addon 打包规则放行 `panorama`（`gameinfo.gi` + `publish_rules.txt`）

`make_vmap.py` 负责第 2 条，`build.ps1` 负责第 1、3 条。

## 构建

```powershell
powershell -File examples/basic-hud/build.ps1
```

产出 `examples/basic-hud/addon/`（约 20KB）：

```text
addon/
├── addoninfo.txt
├── gameinfo.gi
├── cfg/gamemode_custom_server.cfg
├── cfg/maps/de_dust2.cfg
├── maps/hud_bootstrap.vpk
├── panorama/layout/custom_game/npc_hud.vxml_c
├── panorama/layout/custom_game/npc_hud.xml
├── panorama/styles/custom_game/npc_hud.css
├── panorama/styles/custom_game/npc_hud.vcss_c
└── scripts/vscripts/build/huddemo.vjs_c
```

`.xml` / `.css` 源文件一起带上不是必须的，留着方便排查。

## 布局

`panorama/layout/custom_game/npc_hud.vxml`：

```xml
<root>
	<styles>
		<include src="file://{resources}/styles/custom_game/npc_hud.css" />
	</styles>

	<Panel class="Root">
		<Panel id="hud_box" class="HudBox">
			<Label id="hud_title" text="NPC FRAMEWORK" />
			<Label id="hud_line1" text="{s:line1}" />
			<Label id="hud_line2" text="{s:line2}" />
		</Panel>
	</Panel>
</root>
```

三条硬规则：

- `<root>` 里第一个 Panel **不能有 `id`**，只能有 `class`
- 带 `{s:name}` 的 Label **必须有自己的 `id`**
- 颜色用 8 位 hex（`#000000dd`），不要用 `rgba()`

## 脚本

```js
hudRegisterLayout("main", {
    entity: "npc_hud_controller",
    fields: { line1: "hud_line1", line2: "hud_line2" },
    panels: { box: "hud_box" },
});

hudTexts("main", {
    line1: "players: " + alive,
    line2: "t=" + Math.floor(now) + "s",
});
```

`fields` 和 `panels` 是逻辑名到布局 id 的映射。布局改了 id，只改注册这一处。

## 自己做 UI

```js
// 显隐（CSS 里写 .Hidden { opacity: 0 }）
hudVisible("main", "box", false);

// 高亮
hudClass("main", "box", "Warning", true);

// 点击
hudOnClick((e) => Console.Log("clicked " + e.buttonId));
hudInputCapture("main", playerSlot, true);   // 打开鼠标
```

## 调试清单

屏幕什么都没有时，按顺序查：

| 检查 | 怎么看 |
|---|---|
| 实体存在吗 | 日志里有 `[hud] layout attached` |
| 布局编译了吗 | VPK 里有没有 `npc_hud.vxml_c` |
| 打包规则放行了吗 | `vpk_list.py <dir.vpk> panorama/` 有没有输出 |
| 面板被盖住了吗 | 换成大红底 `background-color: #ff0000` 试 |
| tick 在跑吗 | 回调里必须重新 `Instance.SetNextThink(...)` |

详细说明见 [`docs/HUD.md`](../../docs/HUD.md)。
