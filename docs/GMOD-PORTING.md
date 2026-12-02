# GMod → CS2 资产移植指南

这份文档讲的是**怎么把 GMod 的东西搬进 CS2**，不是“直接兼容”。
GMod 的 Lua / NextBot / HL2 NPC 不能运行；能搬的是模型、贴图、音效、动画数据，AI 必须重写。

## 0. 三个参考包（实测）

| 包 | 工坊 ID | 大小 | 内容 | 适合做什么 |
|---|---|---|---|---|
| Tactical Infantry Framework | `3847492320` | 863MB | 115 个 `.mdl`（单 37-43KB，低模）、230 个 Lua（大量动画剪辑数据） | AI/动画参考，不适合直接搬模型 |
| Call of Duty 1 & UO NPCs | `3835965086` | 1172MB | **330 个 `.mdl`（单 3.3MB，完整）**、124 个 Lua（模块化 AI） | **首选移植样例** |
| Bon The Rabbit (DrGBase) | `3541699236` | 219KB | 1 个 Lua（104KB），模型在依赖包 | 单 NPC 逻辑参考 |

结论：**从 COD 1 & UO 开始**。它的模型、音效、动画都在包里，AI 也按 `sv_combat/sv_cover/sv_nav/sv_senses/sv_tactics` 拆开了。

## 1. 解包

GMod 的 `.gma` 用 GMod 自带的 `gmad.exe`：

```powershell
$gmad = 'D:\Soft\Steam\steamapps\common\GarrysMod\bin\gmad.exe'
& $gmad extract -file 'D:\Soft\Steam\steamapps\workshop\content\4000\3835965086\gmpublisher.gma' -out 'D:\Works\CS2\_workshop_analysis\release\gmod_npc\cod'
```

解包后结构：

```text
models/cod1/{american,british,german,russian,efx,props,turrets,...}/*.mdl
materials/...
sound/...
lua/entities/npc_cod1_airborne/{init.lua,sv_combat.lua,sv_cover.lua,sv_nav.lua,sv_senses.lua,sv_tactics.lua,...}
lua/cod1/{sh_config.lua,sh_variants.lua,weapon_data.lua,...}
```

## 2. 模型：`.mdl` → `.vmdl`

**不能改后缀**。Source 1 的 `.mdl` 是编译后的二进制，CS2 要 `.vmdl`（Source 2 资源）。

现实路径：

1. **有源文件（`.qc`/`.smd`/`.blend`）**：用 Source 2 的 `resourcecompiler` 重新编译。这是最干净的路径，但大多数工坊包不附带源文件。
2. **只有 `.mdl`**：用 `Source2Viewer` / `Crowbar` 反编译出 `.smd`，再导入 Blender / Source 2 工具链，重绑骨骼、重导 `.vmdl`。
3. **放弃模型，只做 AI**：用 CS2 现有的 `models/...` 人形模型（如 Dust2 的 CT/T 模型）先跑通逻辑，之后再换皮。

**关键限制**：CS2 的 `SetModel` 只能加载 **map manifest 里已存在**的模型。所以即使转好了 `.vmdl`，也要在 bootstrap vmap 里放一个 `prop_dynamic` 引用它，让资源编译器把它打进 manifest。否则客户端会 `ACCESS_VIOLATION`。

## 3. 动画

- GMod 用 `.vta`（Vertex Animation）或 `.mdl` 内嵌动画；CS2 用 `.vmdl` 的 animgraph / `.vnmclip`。
- 骨骼命名不同（ValveBiped vs CS2 的 `ik_*` / `valvebiped_*`），必须做骨骼映射。
- 最小可行：**先用 CS2 现有人形动画**（idle/walk/run/attack），把 NPC 跑起来；等逻辑稳定后再替换成 COD 的动画。

## 4. 音效

- GMod 用 `.wav`/`.mp3`；CS2 要 `.vsnd` + `soundevents`。
- `resourcecompiler` 可以把 `.wav` 编译成 `.vsnd_c`。
- 语音/枪声这类短音效最容易搬；音乐类要注意版权。

## 5. AI：Lua → VScript

COD 包的 AI 模块可以直接当“设计文档”读：

| Lua 模块 | 作用 | CS2 对应 |
|---|---|---|
| `sv_senses.lua` | 视觉/听觉感知 | `npc_core.vjs` 的 `canSee()` / `canHear()` |
| `sv_nav.lua` | 寻路/避障 | 直线 + 障碍检测（CS2 无 navmesh） |
| `sv_combat.lua` | 战斗决策 | `npc_combat.vjs` |
| `sv_cover.lua` | 找掩体 | 可选，先用固定点 |
| `sv_tactics.lua` | 小队战术 | 后续 |

**不要试图把 Lua 逐行翻译**。先实现一个 5 状态机：

```text
IDLE → 发现玩家 → CHASE → 进入范围 → ATTACK → 死亡 → DEAD
```

## 6. 一条最小可跑的路径（推荐顺序）

1. 先不用 COD 模型，用 CS2 现有人形模型 + `npc_core.vjs`，在 `de_dust2` 上生成 1 个 NPC，验证：生成、移动、受击、死亡、清理。
2. 换模型：把 COD 的一个士兵 `.mdl` 转成 `.vmdl`，在 vmap 里预置 `prop_dynamic`，让 NPC 使用它。
3. 换动画：先只换 idle/walk/run，攻击动画沿用 CS2。
4. 加音效：先加死亡音效，再加枪声/语音。
5. 最后才是小队战术。

## 7. 版权

GMod 工坊包里的模型/贴图/音效大多来自第三方游戏（COD、BF 等）。
**不要在公开仓库或公开工坊 item 里分发这些资产**。自己玩、好友之间用可以；对外发布只发框架和流程，让别人自己准备资产。
