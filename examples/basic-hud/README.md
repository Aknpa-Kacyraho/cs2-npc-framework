# Basic HUD — HUD 模块示例

用 `hud_core.vjs` 在屏幕上放一个面板，显示存活人数和时间，
并且可以**按聊天命令打开一个带按钮的菜单**。

```text
NPC FRAMEWORK
players: 5
t=83s
[A] [B]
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

产出 `examples/basic-hud/addon/`（约 25KB）：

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

## 打开菜单

**聊天栏输入 `!framework_hud`**（再输一次关闭）。

为什么不是按 H：cs_script 没有键盘事件 API，`ClientCommand` 绑键在本机
listen server 上没验证成功。聊天命令是唯一可靠的入口，代价是聊天栏
会出现这条命令。

菜单打开后：

- 点击 A / B 关闭
- 或者等 15 秒自动关闭
- 回合结束也会关闭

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
			<Panel class="HudButtons">
				<Button id="btn_a" class="HudButton"><Label text="A" /></Button>
				<Button id="btn_b" class="HudButton"><Label text="B" /></Button>
			</Panel>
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

hudVisible("main", "box", false);          // 默认隐藏

hudToggleOnChat({                          // 聊天命令打开/关闭
    command: "!framework_hud",
    layout: "main",
    panel: "box",
    timeout: 15,
});

hudOnClick((e) => {                        // 点按钮关闭
    hudClose("main", e.player.GetPlayerSlot());
});
```

`hudTick()` 必须在自己的 think 里调，超时才会生效：

```js
Instance.SetThink(() => {
    hudTick();
    Instance.SetNextThink(Instance.GetGameTime() + 0.25);
});
```

## 实测日志

```text
[hud] layout attached: main (npc_hud_controller)
[hud] chat toggle: '!framework_hud' -> main
[hud] chat player=slot 0 text='!framework_hud'
[hud] open main slot 0 capture=true
[demo] click slot=0 button=btn_b
[hud] close main slot 0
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
| 玩家是不是死了 | 观战状态下面板不渲染 |

详细说明见 [`docs/HUD.md`](../../docs/HUD.md)。
