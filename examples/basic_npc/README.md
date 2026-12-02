# 最小可复现示例：4 个 NPC 在 de_dust2

不需要自定义地图。用官方 `de_dust2` + 一个工坊 addon，把 NPC 注入进去。

**这个目录已经带了一个可编译的 `maps/npc_bootstrap.vmap`**（5 个实体，
模型用 CS2 自带的 `characters/models/ctm_heavy/ctm_heavy.vmdl`，零资源依赖）。
已用 `resourcecompiler` 验证：8 个资源 0 失败，产出 13KB VPK。

## 一键构建

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File examples/basic_npc/build.ps1
```

会生成完整的 `examples/basic_npc/addon/`：

```text
addon/
├── addoninfo.txt
├── gameinfo.gi
├── cfg/gamemode_custom_server.cfg
├── maps/npc_bootstrap.vpk          13 KB
└── scripts/vscripts/build/npcbasic.vjs_c   27 KB
```

把它复制到 `content/csgo_addons/` 或直接作为工坊 addon 上传即可。

注意：编译 vmap 需要 **Online** 版 `gameinfo.gi`（WithBots 版会让 `resourcecompiler`
报 `FATAL ERROR: customnavsystem001`）。

想换成自己的模型，改 `make_vmap.py` 里的 `NPC_MODEL` 后重新生成。

## 文件清单

```text
<addon>/
├── addoninfo.txt
├── gameinfo.gi                       ← VpkDirectories 要 include characters
├── cfg/
│   └── gamemode_custom_server.cfg    ← sv_cheats + spawn_group_load
├── maps/
│   └── npc_bootstrap.vpk             ← 含 point_script + 4 个 prop_dynamic
└── scripts/
    └── vscripts/build/<short>.vjs_c  ← npc_core.vjs + 接线
```

模型放在 `content/csgo_addons/<addon>/characters/models/<npc>/`，
`publish_rules.txt` 里加 `"include" "characters"`。

## 1. addoninfo.txt

```json
{
    maps = [ "de_dust2" ]
    IsPlayable = true
    IsTemplate = false
    HideInTools = false
}
```

## 2. gameinfo.gi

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

## 3. cfg/gamemode_custom_server.cfg

```text
sv_cheats 1
spawn_group_load npc_bootstrap
say [npc] cfg loaded
```

`say` 是探针：如果聊天里看不到它，说明 cfg 没执行（常见于 WithBots gameinfo 或 dedicated）。

**文件必须是 UTF-8 无 BOM**，带 BOM 会让命令全部失效。

## 4. bootstrap vmap

**已经有一份可用的**：`maps/npc_bootstrap.vmap`，编译命令：

```text
resourcecompiler.exe -i <path>\npc_bootstrap.vmap -world -phys -nolightmaps -retail
```

它包含：

| 实体 | targetname | 关键参数 |
|---|---|---|
| `point_script` | `npc_controller` | `cs_script` = `scripts/vscripts/build/npc_bootstrap.vjs` |
| `prop_dynamic` ×4 | `npc_slot_0` … `npc_slot_3` | `characters/models/ctm_heavy/ctm_heavy.vmdl`，`solid` = `2` |

四个 NPC 初始位置随意（脚本会在回合开始时移动到玩家周围）。

**要换成自己的模型**：改 `make_vmap.py` 的 `NPC_MODEL`，重新运行：

```bash
python examples/basic_npc/make_vmap.py
```

`make_vmap.py` 依赖本地的 `cs2-map-mcp` 工具（不随仓库分发），
所以现成的 `.vmap` 已经放在仓库里，普通用户不需要跑它。

也可以直接用 Hammer 打开 `npc_bootstrap.vmap` 编辑实体。

## 5. 脚本

`scripts/vscripts/build/<short>.vjs` 的内容 = `dist/npc_core.vjs` + 接线：

```js
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

// ... dist/npc_core.vjs 的内容 ...

npcSetup({ slots: 4, debug: true });

Instance.OnRoundStart(() => npcOnRoundStart());
Instance.OnRoundEnd(() => npcOnRoundEnd());
```

## 6. 启动

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <addon_id> nomapvalidation true +sv_lan 1
```

## 7. 期望日志

```text
[npc] cfg loaded            ← 聊天里也能看到
[npc] agents 4/4
[npc] installed
[npc] scheduler started (0.25s)
[npc] placed 4/4
[npc] round start sel=0 mov=0 ...
[npc] move slot 0
[npc] attack slot 0 dmg 6 hp 94
[npc] death slot 0 (round_end)
[npc] cleanup slot 0 (round_end)
```

如果只看到 `agents 4/4` 但没有 `placed`，说明 `OnRoundStart` 没触发（还在热身）。
如果 `cleanup skipped`，说明实体已经被移出世界，属于正常。

## 常见失败

| 现象 | 原因 |
|---|---|
| 聊天里没有 `[npc] cfg loaded` | cfg 没执行：gameinfo 是 WithBots / 是 dedicated / 文件带 BOM |
| `agents 0/4` | vmap 里实体名不是 `npc_slot_N`，或 addon 没挂载 |
| NPC 是橙色 ERROR | 模型没打包进 addon，或路径写错 |
| NPC 看不见但日志正常 | `solid 0` + 模型没加载；检查 `Failed loading resource` |
| 子弹打不死 NPC | `solid` 不是 `2` |
