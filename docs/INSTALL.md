# 安装指南：从零到一个能跑的 NPC addon

以「官方地图 + 工坊 addon」为例。整个过程不需要改玩家的任何配置。

## 0. 前提

| 需要 | 说明 |
|---|---|
| CS2 | 1.42.x 验证过 |
| Node.js | 只用 `node scripts/build.js`，也可以直接用 `dist/npc_core.vjs` |
| `resourcecompiler.exe` | 在 `game/bin/win64/`，编译 vmap 用 |
| 一个空 addon 目录 | 下面会建 |

不需要 CounterStrikeSharp，不需要 Metamod。

## 1. 目录结构

```text
<你的 addon>/
├── addoninfo.txt
├── gameinfo.gi
├── cfg/
│   └── gamemode_custom_server.cfg
├── maps/
│   └── npc_bootstrap.vmap      → 编译成 .vpk
└── scripts/
    └── vscripts/build/
        └── <short>.vjs_c       → 由 <short>.vjs 编译
```

`<short>` 是 9 字符以内的唯一标识，会出现在 `scripts/vscripts/build/<short>.vjs` 路径里。
**同一个 `short` 被多个 addon 共用会互相覆盖**，选个独占的。

## 2. addoninfo.txt

```json
{
    maps = [ "de_dust2" ]
    IsPlayable = true
    IsTemplate = false
    HideInTools = false
}
```

## 3. gameinfo.gi（addon 自带）

```text
"GameInfo"
{
	AddonConfig
	{
		"VpkDirectories"
		{
			"include"		"characters"
			"include"		"models"
			"include"		"materials"
			"include"		"particles"
			"include"		"cfg"
			"include"		"maps"
			"include"		"scripts"
			"include"		"addoninfo.txt"
		}
		"AllowAddonDownload"		"1"
	}
}
```

**`characters` 这一行必须有**，否则放在 `characters/models/` 下的模型不会进包。

## 4. cfg —— 两个文件，职责不同

**`cfg/maps/<mapname>.cfg`** 是「订阅即玩」的关键。玩家从 Workshop 菜单选中 addon 时，
游戏执行 `exec maps/<mapname>.cfg`；没有这个文件，菜单启动时什么都不会发生。

```text
cfg/maps/de_dust2.cfg

sv_cheats 1
spawn_group_load npc_bootstrap
say [npc] de_dust2 cfg loaded
```

**`cfg/gamemode_custom_server.cfg`** 只在命令行 `customgamemode` 启动时执行。
**不要**在这里写 `spawn_group_load` —— 两条路径都走时会出现两套 NPC：

```text
cfg/gamemode_custom_server.cfg

sv_cheats 1
say [npc] gamemode cfg loaded
```

每张要支持的地图都要有一个 `cfg/maps/<mapname>.cfg`，内容相同。

- `spawn_group_load` 的组名 = vmap 文件名（不带扩展名）
- `say` 是探针：日志里看不到它，说明 cfg 没执行

**文件必须是 UTF-8 无 BOM。** 带 BOM 会让所有命令失效，且不报明显错误。

## 5. 地图

两种方式：

**A. 用现成的**

```text
examples/basic_npc/maps/npc_bootstrap.vmap
```

它包含 1 个 `point_script` + 4 个 `prop_dynamic`，模型用 CS2 自带的 `ctm_heavy`。

编译：

```text
resourcecompiler.exe -i npc_bootstrap.vmap -world -phys -nolightmaps -retail
```

**B. 自己做**

在 Hammer 里放：

| 实体 | targetname | 关键参数 |
|---|---|---|
| `point_script` | `npc_controller` | `cs_script` = `scripts/vscripts/build/<short>.vjs` |
| `prop_dynamic` ×N | `npc_slot_0` … | `model` = 你的模型，`solid` = `2` |

`solid` 必须是 `2`（bbox），否则子弹打不中，`OnBulletImpact` 不触发。

## 6. 脚本

1. 构建：`node scripts/build.js` → `dist/npc_core.vjs`
2. 新建 `<short>.vjs`：

```js
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

// dist/npc_core.vjs 的全部内容贴在这里

npcSetup({ slots: 4 });
Instance.OnRoundStart(() => npcOnRoundStart());
Instance.OnRoundEnd(() => npcOnRoundEnd());
```

3. 用你的构建流程编译成 `<short>.vjs_c`（`resourcecompiler -i <short>.vjs` 或工具链自带的 vjs 编译）

`// __RUNTIME__` 这一行是模板拼接用的标记，不能删。

## 7. 模型（可选）

想用自己的人形模型：

```text
content/csgo_addons/<addon>/characters/models/<npc>/...
```

并在 `publish_rules.txt`（content 侧）加：

```text
"include" "characters"
```

模型路径写进 vmap 的 `prop_dynamic.model`。
CS2 基础游戏**没有** HL2 怪物模型，要怪物得自己准备资源。

详见 [`MODELS.md`](MODELS.md)。

## 8. 打包上传

工坊包只需要：

```text
addoninfo.txt
gameinfo.gi
cfg/
maps/*.vpk
scripts/vscripts/build/*.vjs_c
characters/...   (如果有模型)
```

## 9. 启动

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <addon_id> nomapvalidation true +sv_lan 1
```

`-disable_workshop_command_filtering` 不能省。

## 10. 验证清单

按顺序看日志，第一个不出现的项就是问题所在：

| 期望 | 说明 |
|---|---|
| 聊天 `[npc] cfg loaded` | cfg 执行了 |
| `Mounting addon <id>`（控制台） | addon 挂载了 |
| `[npc] agents 4/4` | vmap 里找到了 4 个槽位 |
| `[npc] scheduler started` | tick 起来了 |
| `[npc] placed 4/4` | 回合开始、摆放成功 |
| `[npc] move slot 0` | 在移动 |
| `[npc] attack slot 0 dmg 6` | 在攻击 |

## 11. 常见错误

| 现象 | 原因 |
|---|---|
| 聊天没有 `[npc] cfg loaded` | gameinfo 是 WithBots / dedicated / cfg 带 BOM |
| `agents 0/4` | 实体名不对，或 addon 没挂载 |
| NPC 是橙色 ERROR | 模型没进 addon，或路径写错（`models/player/` 在 CS2 不存在） |
| 日志正常但 NPC 看不见 | 模型没加载；看 `Failed loading resource` |
| 子弹打不死 NPC | `solid` 不是 `2` |
| `placed 0/4` | 还没进回合（热身期没有玩家锚点） |
| 游戏未响应 | 大概率是 `QueueAfterThinks` 自排队（见 `LIMITATIONS.md`） |

## 12. 打发布包`n`n```powershell`npowershell -File scripts/package.ps1`n# → dist/basic_npc-v1.0.0.zip`n```n`n打包前会检查 5 个必需文件、cfg 无 BOM、gameinfo 含 `characters`、脚本大小合理。`n`n## 13. 前置检查脚本

```bash
node scripts/build.js
```

会检查产物里没有 `import`/`export`、没有 `Instance.GetTime()`、关键函数存在。
CI 里跑的是同一套。
