# 实机验证记录

每条结论都标了证据来源。环境：CS2 1.42.0.1 / CounterStrikeSharp 1.0.381 / Windows，
`de_dust2` + 工坊 addon `customgamemode` + `-disable_workshop_command_filtering`。

## 1. tick 调度

**`Instance.SetThink` 是可用的**，之前的"不触发"是拼错 API 导致的。

```js
Instance.SetThink(think);
Instance.SetNextThink(Instance.GetGameTime() + 0.25);   // 不是 GetTime()
```

`Instance.GetTime()` 不存在。拼错时 `SetThink(cb)` 本身不报错，只在"排下一次"时抛
`TypeError: Instance.GetTime is not a function`，表现就是回调永不触发。

实测日志（1286 次，dt 恒定）：

```text
THINK_REGISTERED
THINK_TICK_1_dt0.25 ... THINK_TICK_10_dt0.25
THINK_STOP_BEGIN_at_10
THINK_STOP_RESULT_ticks_10     ← 停排后 2 秒 tick 不增长
THINK_TICK_11
THINK_RESUMED_at_11
```

`Instance.QueueAfterThinks(cb)` 可用于**一次性**延迟到"世界状态稳定"（移动实体、改速度）。
有限次链式（20 次）验证无异常：

```text
QUEUE_AFTER_THINKS_20_OK
```

**但它不能自排队做常驻循环。** 回调里再 `QueueAfterThinks` 会在同一 tick 继续执行，
跑满 1024 次/tick 的预算后服务器失去响应：

```text
2026-12-02 两次启动，游戏均在 60 秒内未响应
```

常驻循环用 `SetThink` + `SetNextThink`。

CS2 **没有** `Instance.SimpleTimer` / `CreateTimer`（那是 Garry's Mod 的 Lambda vScript）。

## 2. BOT 判定

**`CSPlayerPawn.IsBot()` 不存在**，`IsBot()` 在 `CSPlayerController` 上。

在 pawn 上调用会抛异常，被 try/catch 吞掉后表现为"所有 BOT 都是真人"：

```text
BOT_PROBE_ROUND_START ctrl=11 pawns=11/0   ← 11 个 player，0 个被判为 bot
```

正确写法：

```js
const ctrl = pawn.GetPlayerController();
const isBot = ctrl ? ctrl.IsBot() : false;
```

## 3. 移动

纯直线追踪会卡，保守策略把 `blocked` 压到 0：

```text
stage 2B: selected_moved_blocked_targetChanged_stuck
          NPC_ROUND_END_SUMMARY_11_248_4_12_7
          NPC_STAGE2_SUMMARY_12_269_4_12_8
```

参数：航点上限 200、每 0.5s 重算、最小间距 56、6 秒无进展进 2 秒冷却。

**没有 navmesh**，不做过完整寻路；`stuck` 是真实上限（约 6 次/3 回合）。

## 4. 伤害

`Entity.TakeDamage({ damage })` 走游戏正常流程（护甲、出生保护、死亡判定都在），
返回**实际生效**的伤害：

```text
NPC_ATTACK_2_dmg0_hp100_alivetrue    ← 出生保护期，返回 0
NPC_ATTACK_0_dmg6_hp94_alivetrue     ← 正常扣血
```

汇总：

```text
stage 3: selected_moved_blocked_targetChanged_stuck_attacks_damage_kills
         NPC_STAGE3_SUMMARY_10_412_0_35_6_42_196_1
```

不要用 `SetHealth` 伪造攻击，它会绕过护甲和死亡判定。

## 5. 生命周期

```text
stage 2C: ..._deaths_cleanups
          NPC_ROUND_END_SUMMARY_25_921_1_33_21_43_220_1_1_1
          NPC_ROUND_END_SUMMARY_53_2012_1_74_41_76_286_1_9_9
          NPC_ROUND_END_SUMMARY_67_2317_1_133_51_127_421_1_13_13
```

4 回合：2317 次移动、127 次攻击、421 伤害、13 次死亡 + 13 次清理，零残留。

**坑：实体移到地图外后句柄会失效。**

```text
NPC_ENTITY_REBOUND_0
NPC_ENTITY_REBOUND_1
NPC_ENTITY_REBOUND_2
NPC_ENTITY_REBOUND_3
NPC_PLACED_4_of_4
```

`Teleport` 到 z=-4096 之后 `ent.IsValid()` 返回 false，但实体还在 ——
必须用 `FindEntitiesByName` 重新绑定，否则下一回合无法复活（表现为
`NPC_DUPLICATE_DEATH_IGNORED_0`）。

## 6. 模型

**`models/player/custom_player/legacy/*.vmdl` 在 CS2 里不存在**。
`models/player/` 下只有 `contactshadow_leftfoot` / `contactshadow_rightfoot`。
人形模型在 `characters/models/<组>/<名>.vmdl`（见 `MODELS.md`）。

**跨 addon 引用不可行**：

```text
Failed loading resource "characters/models/airi/airi.vmdl_c" (ERROR_FILEOPEN: File not found)
```

CS2 只有一个 `customgamemode` 挂载入口；MAM 的 `mm_extra_addons` 只在 `-dedicated` 生效。
把模型复制进自己的 addon 后正常渲染（见 `MODELS.md` 的步骤）。

**人形模型不能 `SetColor` / `Glow`**：会渲染成体积巨大的红色 `ERROR` 模型，日志无报错。

## 7. 动画

`cs_script` 没有 `SetAnimation` 方法，动画要通过实体输入：

```js
Instance.EntFireAtTarget({ target: ent, input: "SetAnimationLooping", value: "run_all" });
```

输入**确实到达了实体**：

```text
Dynamic prop npc_slot_0 (model characters/models/airi/airi.vmdl): no sequence named: idle
```

这行不是失败，是"序列名不对"。换成模型真实存在的序列名即可。
`vmdl_c` 里的序列名是哈希存储的，读不出明文，只能试。

## 8. 无法动态创建实体

```text
Method Entities.Spawn invoked with bad classname for entities[0]. Got npc_zombie.
```

`npc_zombie` / `npc_headcrab` / `npc_antlion` / `npc_combine_s` 全部是 bad classname。
CS2 引擎保留 HL2 NPC 类的名字，但不能运行时创建；所有 NPC 必须预置在 vmap 里
（`gm_bigcity` 沙盒就是这么做的：`spawn_group_load` 加载 core 地图）。

## 9. 调试

`-condebug` 的日志在 listen server 和 dedicated 下都经常不落盘。可靠替代：

```js
Console.ServerCommand("say [npc] " + msg);
```

客户端聊天可见，截图即证据。本项目的所有阶段判断都靠这个。

## 10. 工坊 addon 的 cfg 执行

`customgamemode` 的 cfg 在 **listen server + Online gameinfo** 下正常执行，
在 **WithBots gameinfo** 下不执行（`say` 探针不出现），在 **dedicated** 下也不执行。
所以 VScript 路线只能在 listen server + Online 下调试。

## 11. 框架 v1.0 整机验证

组合以上全部机制的 `src/npc/npc_core.vjs` 实机跑通：

```text
[npc] installed
[npc] agents 4/4
[npc] tick mode think interval 0.25
[npc] death slot 0 (round_end)
[npc] cleanup slot 0 (round_end)
... slot 1..3
[npc] placed 4/4
[npc] round start ...
[npc] attack slot 3 dmg 6 hp 76
[npc] stuck slot 0 / chase slot 0
```

要点：

- `SetThink` 循环稳定，50 秒无异常、无报错
- 生命周期正常：回合结束 4 个全部 DEAD + CLEANUP，下一回合 `placed 4/4`
- `TakeDamage` 造成真实伤害（`dmg 6 hp 76`）
- `stuck` 出现得多是正常的，直线移动没有避障

## 12. 一个会卡死服务器的写法（重要）

**`QueueAfterThinks` 不能自排队做常驻循环。**

```js
// ✗ 这样会让游戏失去响应
function loop() { step(); Instance.QueueAfterThinks(loop); }
```

实测两次：

```text
12/02 12:56 启动 → 3 秒后进程退出
12/02 12:59 启动 → 60 秒时 alive=False
```

原因：`QueueAfterThinks` 的文档写着"队列处理中新增的回调会在同一 tick 继续执行"，
自排队会一直跑到每 tick 1024 个回调的预算，把服务器 CPU 打满，客户端表现就是"未响应"。

常驻循环必须用 `SetThink` + `SetNextThink(GetGameTime() + interval)`。
`QueueAfterThinks` 只用于一次性延迟。
## 13. per-slot 配置（Configuration 层）

四个 NPC 可以各自不同强度，不用改核心代码：

```js
npcSetup({
    slotsConfig: {
        0: { maxHealth: 500, speed: 70, attackDamage: 20 },
        1: { maxHealth: 60, speed: 150 },
    },
});
```

实测（同一回合）：

```text
[verify] slot 0 maxHP=500 speed=70  dmg=20 hp=500
[verify] slot 1 maxHP=60  speed=150 dmg=6  hp=60
[verify] slot 2 maxHP=100 speed=110 dmg=6  hp=100
[verify] slot 3 maxHP=100 speed=110 dmg=6  hp=100
```

未覆盖的字段回落到全局默认（slot 1 的 `dmg=6` 就是全局值）。

## 14. 示例 vmap 编译验证

`examples/basic_npc/maps/npc_bootstrap.vmap`（5 个实体，模型用 CS2 自带的
`characters/models/ctm_heavy/ctm_heavy.vmdl`）：

```text
OK: 8 compiled, 0 failed, 0 skipped
npc_bootstrap.vpk  13318 bytes
```

零第三方资源依赖，可被 `resourcecompiler` 直接编译。
## 15. 幂等性（P0）

故意连续调用两次 `npcOnRoundStart()`：

```text
[verify] before agents=4
[verify] after1 agents=4 placed=4
[npc] round start repeated, re-placing
[verify] after2 agents=4 placed=4      ← 没有变成 8 个
```

故意连续调用两次 `npcOnRoundEnd()`：

```text
[npc] round end ... dead=0 clean=0
[npc] round end ... dead=4 clean=4
[verify] roundend twice ok, dead=4 clean=4   ← 没有重复计数
```

同一批日志里 `relink=4` 说明回合结束把实体移出世界后，下一回合四个句柄全部重新绑定成功。
## 16. 未验证的能力（发布时必须标注）

下面这些**没有**实机验证，不能当成 PASS：

| 能力 | 状态 | 原因 |
|---|---|---|
| `OnScriptReload` 热重载清理 | NOT VERIFIED | 需要 `-tools` 模式保存脚本才会触发，本机未跑过 |
| 跨版本 agent 结构迁移 | NOT VERIFIED | 代码选择"重载后重建 agent"而不是迁移，未实机 |
| 自定义地图 | NOT VERIFIED | 只在 de_dust2 验证过 |
| 超过 4 个 NPC 并发 | NOT VERIFIED | 4 个是实测上限 |
| 多 addon 同时挂载 | NOT VERIFIED | 结构上不支持（只有一个 `customgamemode`） |

发布文案里应写「代码审查通过、未实机」，而不是「已支持」。

## 17. 定位

不是「CS2 的 GMod NextBot 替代品」。准确说法：

> A lightweight, extensible NPC framework for CS2, built on the native
> JavaScript scripting system (`cs_script`).

价值不在复刻 GMod 的全部能力，而在 CS2 原生脚本环境里提供一套
可复用、可配置、可扩展的 NPC 运行时。
## 18. Integration 层（npcBootstrap）

`npcBootstrap` 只做资源绑定，不碰生命周期。正反两条路径都验证过：

```text
[verify] boot valid=true  slots=4 errors=
[verify] bad  valid=false errors=missing:nope_a,missing:nope_b
```

- 正常：`prefix + count` 找到 4 个实体，`valid=true`
- 失败：显式给不存在的名字，返回 `valid=false` 和逐条错误，不抛异常

支持显式命名（`names: [...]`），所以 Core 不被 `npc_slot_N` 这一种约定绑死。

## 19. 第二张地图（de_mirage）

同一份 Core、同一份 Integration、同一个 vmap，只改启动参数 `+map de_mirage`：

```text
[npc] agents 4/4
[npc] placed 4/4
[npc] attack slot 0 dmg 6 hp 94
[npc] attack slot 1 dmg 6 hp 88
[npc] attack slot 2 dmg 6 hp 82
[npc] attack slot 3 dmg 6 hp 76
```

生成、摆放、攻击全部正常，说明框架不依赖 de_dust2 的几何或资源。

**没有测量**：不同高度、狭窄走廊、开阔地下的移动质量差异。这属于 v1.2 的移动诊断，
不能因为一张图上跑通就宣称「所有地图兼容」。

## 20. 发布包

```text
powershell -File scripts/package.ps1
→ dist/basic_npc-v1.0.0.zip   17133 bytes
```

打包前检查 5 项：addoninfo / gameinfo / cfg / vmap / 编译后的脚本，
另外检查 cfg 无 BOM、cfg 含 `spawn_group_load` 和 `sv_cheats`、
addon gameinfo 含 `characters`、脚本大小合理。
## 21. 移动质量数据（第一次有真实数据）

之前玩家站着不动，NPC 直线走过来就能打到，`stuck` 一直是 0，拿不到分布。
改用 `targetBots: true` 让 NPC 追会跑会躲的 BOT，才有真实数据。

单回合（约 100 秒，4 个 NPC 追 10 个 BOT）：

```text
MOVE_SUMMARY stuck=33 recovered=29 near=12 mid=16 far=5 blockedMoves=0
```

| 指标 | 值 | 解读 |
|---|---|---|
| `stuck` | 33 | 次数很多，但要看恢复率 |
| `recovered` | 29 | **88% 的卡住能自己恢复** |
| `near` | 12 | 卡住时离目标 ≤200 |
| `mid` | 16 | 200–800 |
| `far` | 5 | >800 |
| `blockedMoves` | 0 | 间距约束从来不是瓶颈 |

典型日志：

```text
[npc] stuck slot 3 toTarget 72  toGoal 97  blocked 0
[npc] stuck slot 0 toTarget 468 toGoal 200 blocked 0
[npc] stuck slot 1 toTarget 92  toGoal 20  blocked 0
```

`toGoal` 基本都在 200 以内（等于航点上限），说明航点生成正常，不是航点算法的问题。

**结论**：卡住是「短暂绕不过去然后自己缓过来」，不是死锁。按评审定的门槛
（偶发 + 能恢复 = 接受），**现在没有理由引入 TraceLine 局部避障**。

需要避障的信号应该是：

- `recovered / stuck` 明显下降（比如低于 50%）
- 同一个 slot 短时间内反复 stuck 且位置不变
- `blockedMoves` 持续增长
## 22. persistentStuck 复测（6 回合）

上一节的数据不够下结论，评审要求加 `persistentStuck`（同一 NPC 连续 3 次 stuck 且位移 <32）
并跑多回合。结果：

```text
stuck=8   recovered=8   persistent=0  near=1  mid=6  far=1  blockedMoves=0
stuck=23  recovered=22  persistent=0  near=10 mid=12 far=1  blockedMoves=0
stuck=46  recovered=45  persistent=0  near=21 mid=17 far=8  blockedMoves=0
stuck=59  recovered=58  persistent=0  near=24 mid=24 far=11 blockedMoves=4
stuck=69  recovered=68  persistent=0  near=27 mid=30 far=12 blockedMoves=4
```

累计 6 回合（4 NPC 持续追 10 个 BOT）：

| 指标 | 值 |
|---|---|
| `stuck` | 69 |
| `recovered` | 68（**98.5%**） |
| `persistentStuck` | 1（只出现在最后一回合） |

唯一一次：

```text
[npc] PERSISTENT_STUCK slot 2 at -488,1458
```

### 结论

按评审的门槛：

> 少量 persistentStuck，但能自行脱困 → 记录，暂不升级

现在正是这一档：**6 回合 69 次卡住，98.5% 自己恢复，只有 1 次真正卡死在同一点**。

**决定：v1.2 不引入 TraceLine 避障，也不调 `minSpacing`。**

要重新评估，需要出现：

- `recovered / stuck` 低于 50%
- 同一回合多次 `PERSISTENT_STUCK`
- `blockedMoves` 和 `stuck` 同步快速增长

### 数据采集方法

`persistentStuck` 需要"连续卡住"才会触发，玩家站着不动永远测不出来。
必须用 `targetBots: true` 让 NPC 追会移动的目标，详见 `docs/TEST-PLAN.md`。
## 23. 「订阅即玩」的机制确认（关键）

之前一直以为工坊启动需要玩家手输 `customgamemode`。查了
[Source 2 Wiki: Addons over existing maps](https://source2.wiki/Basics/working-on-content/addons/addons-over-maps)
（更新于 2026-09-29）后确认不是：

> Picking the item in the workshop menu ingame launches the map this key advertises
> with the addon mounted, so the player never types anything.
>
> The menu sets a map group of the form `@workshop/<id>/<map>`, which the server turns
> into `map <map> customgamemode=<id> nomapvalidation=true`, with `<map>` taken from
> the item's `maps` key.

也就是说：**只要 `addoninfo.txt` 里有 `maps = ["de_dust2"]`，玩家从 Workshop 菜单点就能进，
不需要任何命令。**

### 之前漏掉的一环

同一页还写着：

> On level init the game runs `exec maps/<mapname>.cfg`, which resolves as
> `cfg/maps/<mapname>.cfg`.

我们之前只做了 `cfg/gamemode_custom_server.cfg`，**没有做 `cfg/maps/<map>.cfg`**。
所以菜单启动时 `spawn_group_load` 根本不会执行。

补上之后实测：

```text
[EngineServiceManager] Mounting addon '3848979195'
[InputService] execing maps/de_dust2.cfg
[cs_script] [npc] agents 4/4
[cs_script] [npc] placed 4/4
```

### 踩到的双加载

第一版补完 cfg 后出现了两套 NPC：

```text
[npc] agents 4/4
[npc] agents 0/4      ← 第二个 point_script
```

因为命令行启动会**同时**执行 `gamemode_custom_server.cfg` 和 `cfg/maps/<map>.cfg`，
两个都写了 `spawn_group_load`。

修法：

- `gamemode_custom_server.cfg` 只留 `sv_cheats 1`（通用）
- `cfg/maps/<map>.cfg` 负责 `sv_cheats 1` + `spawn_group_load`

修完只剩一次 `agents 4/4`。

### 结论

**「订阅 → 从 Workshop 菜单选中 → 进入地图 → NPC 出现」这条链路在机制上是成立的。**
仍然没有真人从头点一遍的录像证据，但引擎行为已经用 `execing maps/de_dust2.cfg` 确认。
## 24. 伤害钩子（武器模块的地基）

`Instance.OnModifyPlayerDamage` 返回 `{ damage }` 可以改实际结算的伤害。实测：

```js
Instance.OnModifyPlayerDamage((event) => ({ damage: event.damage * 2 }));
```

```text
[npc] attack slot 0 dmg 12 hp 88    ← 基础 6，翻倍后 12
```

**能改**：`damage`、`damageTypes`、`damageFlags`（比如 `IGNORE_ARMOR`）、`abort`。
**拿得到**：`player`（受害者）、`hitGroup`、`inflictor`（子弹的枪主）。

这是 VScript 里唯一能改「武器造成多少伤害」的地方 —— `CSWeaponData` 的
`GetDamage` 是只读的，没有对应的 `Set`。
## 25. WEAPON-001：伤害事件的覆盖范围

`docs/ROADMAP.md` 里列的三个前置问题，前两个已经有答案。

### 真实子弹：信息完整

```text
[w1b] dmg=33.36 hit=3 inf=player wpn=weapon_hkp2000 base=35
[w1b] dmg=29.01 hit=2 inf=player wpn=weapon_hkp2000 base=35
[w1b] dmg=20.06 hit=7 inf=player wpn=weapon_hkp2000 base=35
[w1b] dmg=35.78 hit=3 inf=player wpn=weapon_glock base=30
```

| 字段 | 值 | 说明 |
|---|---|---|
| `event.damage` | 小数（33.36） | **距离衰减已经算进去**，不是基础值 |
| `event.inflictor` | `player` | 开枪的人 |
| `event.weapon` | `CSWeaponBase` | 能拿到 `GetData().GetName()` 和 `GetDamage()` |
| `event.hitGroup` | 2/3/4/7 | 命中部位 |

**所以武器模块可以按武器、按部位、按攻击者做效果。**

### NPC 的 `TakeDamage`：没有武器信息

```text
[w1] dmg=5 hit=-1 inf=worldent wpn=none
```

NPC 用 `TakeDamage({ damage })` 打的伤害，`inflictor` 是 `worldent`、`weapon` 是 `none`、
`hitGroup` 是 `-1`。

**结论**：武器效果只对真实子弹生效，对 NPC 的 `TakeDamage` 无效。
要做「NPC 打出武器效果」，得给 `TakeDamage` 传 `inflictor`，但这会改变击杀归属，
需要单独验证（不在 v1.5 范围）。

### 还没验的

- 多个效果同时修改同一个伤害事件时的执行顺序
- 返回 `damageFlags` 会不会覆盖其他系统改的标志
- 玩家对玩家、环境伤害（摔落）是否走同一条路径
### 多个伤害回调：只有一个生效

注册两个 `OnModifyPlayerDamage`：

```js
Instance.OnModifyPlayerDamage((e) => ({ damage: e.damage + 10 }));  // hookA
Instance.OnModifyPlayerDamage((e) => ({ damage: e.damage * 2 }));   // hookB
```

实测只有第一个触发：

```text
[hookA] in=6.73  -> 16.73
[hookA] in=34.23 -> 44.23
（hookB 一条都没有）
```

**结论：`OnModifyPlayerDamage` 只保留一个回调**，第二次注册不会叠加。
这和社区文档里说的「每个 hook 只持有一个 callback」一致。

**对武器模块的影响**：不能靠注册多个回调来做效果组合，必须自己在**一个**回调里
按优先级依次执行所有 effect，再把结果合并返回。这是 `docs/ROADMAP.md` 里
「Framework Event Adapter」那一层存在的原因。
## 26. Weapon Module 效果链（实机）

三个效果同时注册，验证优先级、匹配、异常隔离。

```js
weaponRegisterEffect("double_glock", { priority: 100, match: c => c.isWeapon("weapon_glock"), apply: c => ({ damage: c.damage * 2 }) });
weaponRegisterEffect("bonus_glock",  { priority: 50,  match: c => c.isWeapon("weapon_glock"), apply: c => ({ damage: c.damage + 5 }) });
weaponRegisterEffect("throws",       { priority: 10,  match: c => c.isWeapon("weapon_hkp2000"), apply: () => { throw new Error("intentional"); } });
```

实测：

```text
[weapon] dmg weapon_glock    27.54 -> 60.07    ← 27.54 × 2 + 5
[weapon] dmg weapon_glock    34.45 -> 73.90
[weapon] dmg weapon_sg556    29.03 -> 29.03    ← 不匹配，原样通过
[weapon] dmg weapon_ak47     43.01 -> 43.01
[weapon] effect 'throws' apply threw: Error: intentional
[weapon] dmg weapon_hkp2000  36.64 -> 36.64    ← 异常被隔离，伤害不变
```

### 三条规范都成立

| 规范 | 结果 |
|---|---|
| 优先级降序执行 | `×2`（100）先于 `+5`（50），结果是 `×2+5` |
| 只对匹配武器生效 | glock 被改，sg556 / ak47 原样 |
| 单个效果抛异常不影响其它 | `throws` 报错后，`hkp2000` 仍正常结算（伤害不变） |

### 模块独立性

`weapon_core.vjs` 单独构建 9.4KB，不依赖 `npc_core.vjs`。
两个模块各自有 `weaponGetApiVersion()` / `npcGetApiVersion()`。
## 27. Weapon 模块独立运行（W5 验收）

只加载 `weapon_core.vjs` + 示例效果，**不加载任何 NPC 代码**：

```text
[weapon] dmg weapon_hkp2000 39.24 -> 70.64    ← 39.24 × 1.8（暴击）
[weapon] dmg weapon_hkp2000 31.98 -> 28.78    ← 31.98 × 1.8 × 0.5（暴击 + 低血保护）
[demo] CRIT on weapon_aug
[weapon] dmg weapon_aug 33.96 -> 61.12
[demo] events=11 matched=13 modified=11 errors=0
```

**全程没有一条 `[npc]` 日志**，说明武器模块不依赖 NPC 模块。

### W5 验收对照

| ID | 项 | 结果 |
|---|---|---|
| W5-01 | 独立构建 | ✅ `dist/weapon_core.vjs` 9.4KB，不含 NPC |
| W5-02 | 独立运行 | ✅ 无 `[npc]` 日志 |
| W5-03 | 双倍伤害 | ✅ 多组数据符合 |
| W5-04 | 低血加成 | ✅ `28.78 = 31.98 × 1.8 × 0.5` |
| W5-05 | 暴击可复现 | ✅ `CRIT_CHANCE = 1` 时每发必暴 |
| W5-06 | 效果组合 | ✅ 优先级 200 → 100 → 50 |
| W5-07 | 异常隔离 | ✅ 见第 26 节 |
| W5-08 | 普通武器 | ✅ 不匹配时原样通过 |

## 28. HUD 模块（实机，含 9 个失败尝试）

HUD 是三个模块里坑最多的一个：布局文件、地图实体、资源编译、文本变量，
每一层都能让你「什么都看不见」而**没有任何报错**。

### 最终跑通的链路

```text
panorama/layout/custom_game/npc_hud.vxml      ← 源文件，扩展名必须 .vxml
panorama/styles/custom_game/npc_hud.css
        ↓ resourcecompiler -i <vxml> -game <csgo> -nop4
panorama/layout/custom_game/npc_hud.vxml_c
panorama/styles/custom_game/npc_hud.vcss_c
        ↓ 打包进 addon（VpkDirectories + publish_rules 都要 include panorama）
工坊 VPK
        ↓ 地图 vmap 里放 custom_hud_layout 实体，layout 指向 .vxml
屏幕
```

实机结果（`players` 和 `t=` 都是每秒刷新，不是静态文本）：

```text
NPC FRAMEWORK
players: 5
t=83s
```

模块日志：

```text
[demo] hud module ready, api 1
[hud] installed (api 1)
[hud] layout attached: main (npc_hud_controller)
```

### 失败路径（全部实测）

| # | 做法 | 结果 |
|---|---|---|
| 1 | 只把 `.xml` 放进 addon | 不显示，无报错 |
| 2 | `.xml` 当源文件编译 | `0 compiled, 1 failed` |
| 3 | 编译成 `.vxml_c` 但地图里没有实体 | 不显示，无报错 |
| 4 | `<root class="...">` 根节点带属性 | 编译失败 |
| 5 | 第一个 Panel 带 `id` | `Found root panel with 'id' attribute, which is not permitted` |
| 6 | `position: 24px 24px` 放左上角 | 被小地图盖住，误判为「不显示」 |
| 7 | `position: 400px 20px` 放顶部 | 被队伍 HUD 盖住 |
| 8 | `horizontal-align: center` | 不生效，根容器没有可用宽高 |
| 9 | `SetThink` 后不调 `SetNextThink` | tick 只跑一次，文本永远停在初始值 |
| 10 | `{s:name}` 设在父 Panel 上 | 文本为空 |

### 文本更新的正确写法

```xml
<Label id="hud_line1" text="{s:line1}" />
```

```js
hud.SetDialogVariableString("hud_line1", "line1", "players: 4");
```

**每个带 `{s:}` 的 Label 必须有自己的 id**，变量设在 Label 上。
写在祖先 Panel 上不会向下传递 —— 这是最容易错的一步。

### CSS 限制（Panorama 不是网页）

实测被静默丢弃的：`display`、`flex-direction`、`rgba()`、`calc()`。
可用的：`flow-children: down`、8 位 hex 颜色、`position: x y 0`、`opacity`。
`root` 下的第一个 Panel 不能带 `id`，但可以带 `class`。

### 验收对照

| ID | 项 | 结果 |
|---|---|---|
| H1-01 | 模块独立构建 | ✅ `dist/hud_core.vjs` 9.1KB，不引用 npc / weapon |
| H1-02 | 布局加载 | ✅ `[hud] layout attached: main (npc_hud_controller)` |
| H1-03 | 静态文本 | ✅ 标题渲染 |
| H1-04 | 动态文本 | ✅ `players: 5`、`t=83s` 持续刷新 |
| H1-05 | 与原生 UI 共存 | ✅ 回合结算面板出现时自动隐藏 |
| H1-06 | 点击回调 | ✅ `click slot=0 button=btn_b` + `input capture off` |
| H1-07 | 输入捕获 | ✅ `capture=true`（`IsInputCaptureEnabled` 回读） |
| H1-08 | 菜单超时 | ✅ `open 15s` → `close` |
| H1-09 | 回合结束释放 | ✅ `round end, capture released` |
| H1-10 | BOT 隔离 | ✅ 修掉第一版 11 个 slot，变成 `slots=1` |
| H1-11 | 聊天命令打开 | ✅ `chat player=slot 0 text='!framework_hud'` → `open main slot 0` |
| H1-12 | 客户端绑键（按 H） | ⚠️ 本机 listen server 未成功，保持 Experimental |

## 29. HUD 菜单交互（「按 H」的替代方案）
HUD 从「回合开始自动抢鼠标 20 秒」改成「玩家主动打开」。

实测证据：

```text
[hud] chat player=slot 0 text='!framework_hud'    ← OnPlayerChat 收到
[hud] open main slot 0 capture=true               ← 面板显示 + 鼠标捕获
[hud] close main slot 0                           ← 超时/点击关闭
```

三个硬约束：

1. **cs_script 没有键盘事件 API**。按 H 只能靠 `ClientCommand` 绑键，
   本机 listen server 的本地玩家上没成功，远程客户端无证据。
   所以 v1 用聊天命令，绑键标 Experimental。
2. **聊天命令无法静默**。玩家发的 `!framework_hud` 会出现在聊天栏，
   引擎没有拦截口。接受这个副作用。
3. **超时必须有**。玩家打开菜单后不知道怎么关，会以为游戏卡死。
   默认 15 秒自动释放，所有关闭路径都走 `hudClose` 幂等释放。
4. **多人同时开菜单不支持**。全局 class 会影响所有玩家，A 关闭会让 B 也消失。
   契约里标成已知限制，等单独验证 per-player 可见性再升级。

## 30. Weapon 契约测试（W7 收尾）

不启动游戏，直接跑构建产物。`Instance` / `Console` 用普通对象 mock，
通过 `new Function` 注入。

```powershell
node tests/weapon_contract/test.js
```

```text
ok   W7-01 same name, later registration wins
ok   W7-01 only one effect remains
ok   W7-02 first event: new effect is not executed
ok   W7-02 first event: existing effect still ran
ok   W7-02 second event: new effect runs
ok   W7-02 second event: chain result includes B
ok   W7-03 undefined / {} / bad values / throw leave damage unchanged
ok   W7-03 errors were counted
ok   priority: descending, later effect sees the flowing value

passed 9, failed 0
```

### W7-02 的关键证据

事件处理函数在每次调用开头取一次效果列表快照：

```js
function weaponRunEffects(event, ctx) {
    const effects = weaponSortedEffects();   // 快照，之后不再读注册表
    ...
}
```

测试在 `A` 的 `apply` 里注册 `B`：

```text
第一次事件：A 执行，B 不执行（bRuns=0），结果 damage=20
第二次事件：B 执行（bRuns=1），结果 damage=99
```

这证明了「事件开始时确定参与者，执行期间新增的效果从下一次事件生效」，
不是靠文档承诺，是可重复的断言。

### W7-03 的一个语义选择

非法返回值（`-1` / `NaN` / `"50"`）只拒绝**当前效果的那次修改**，
不中止整个效果链。后面的效果照常跑。

测试里 4 个错误效果同时注册，最终 `errors=4`、伤害不变。
如果将来要改成「非法值中止整条链」，必须升 API 版本。
## 31. 模块故障注入（CD-08）

不启动游戏，mock 运行时，分别让三个模块失败，确认失败被明确报告且互不影响。

```powershell
node tests/module_faults/test.js
```

```text
ok   CD-08-A missing entities are reported, not thrown
ok   CD-08-A errors name the missing entities
ok   CD-08-A no slots were bound
ok   CD-08-A API version check does not throw
ok   CD-08-A future API is rejected, not thrown
ok   CD-08-B effect without apply is rejected
ok   CD-08-B effect with non-function apply is rejected
ok   CD-08-B empty effect name is rejected
ok   CD-08-B nothing was registered
ok   CD-08-B rejection is logged with the module prefix
ok   CD-08-C layout registration accepts a name
ok   CD-08-C layout with no entity field is rejected
ok   CD-08-C writing to a missing entity returns false
ok   CD-08-C second write also returns false, no throw
ok   CD-08-C missing layout is reported once, not every write
ok   CD-08-C warning names the entity
ok   CD-08-D all three API versions readable
ok   CD-08-D NPC failure does not throw
ok   CD-08-D weapon still usable after NPC failure
ok   CD-08-D HUD still usable after both

passed 20, failed 0
```

### 三条失败路径

| 故障 | 表现 | 诊断 |
|---|---|---|
| NPC 实体缺失 | `npcBootstrap` 返回 `valid:false` | `errors: ["missing:nope_a", ...]` |
| Weapon 注册非法 | `weaponRegisterEffect` 返回 `false` | 日志带 `[weapon]` 前缀 |
| HUD 布局缺失 | 写入返回 `false`，不抛异常 | `layout entity not found: missing_entity`，只警告一次 |

### 两条重要的隔离性质

1. **失败不传播**：NPC 绑定失败后，Weapon 和 HUD 仍然可用（CD-08-D）。
2. **失败不刷屏**：HUD 找不到布局只警告一次，后续写入静默返回 `false`。
   否则一个缺失的布局会淹没所有其他日志。

### 和「运行时降级」的区别

初始化失败返回 `false` 并记日志，是**明确的失败**。
模块不会假装成功然后再也不工作 —— 例如 HUD 写入失败每次都返回 `false`，
调用方可以据此决定是否继续显示。
## 32. NPC 碰撞与贴地（缺陷修复）

### 问题

用户报告：NPC 能穿人、穿墙，无视高度，`z` 永远是出生值。

根因是移动只做了一件事：

```js
agent.ent.Teleport({ position: { x, y, z: self.z } });
```

`Teleport` 不做任何碰撞检测，`z` 直接沿用上一帧。所以：

| 现象 | 原因 |
|---|---|
| 穿墙 / 穿门 / 穿玩家 | 没有 trace，坐标直接写 |
| 上坡陷进地里 | `z` 从不重新采样 |
| 下坡悬空 | 同上 |
| 从二楼掉不下去 | 同上 |

### 修复

`src/systems/movement.js` 加了三个函数：

```text
npcTraceBox(agent, from, to)   Instance.TraceBox，用 32x32x72 的碰撞盒
npcSteer(...)                  直线走不通时 0/±30/±60 度采样，选能走最远的
npcGroundZ(agent, pos)         从 pos.z+24 向下 trace 160，找地面高度
```

移动流程：

```js
let next = npcSteer(agent, self, dirX, dirY, step);   // 碰撞 + 绕行
next = npcApplySpacing(agent, next);                  // NPC 之间不重叠
next.z = npcGroundZ(agent, next);                     // 贴地
agent.ent.Teleport({ position: next });
```

NPC 之间的 trace 用 `ignoreEntity` 排除，间距交给 `minSpacing`；
玩家和地图几何体照常参与碰撞。

### 实测数据

碰撞生效后第一次跑（de_dust2，4 NPC 追 BOT）：

```text
MOVE_SUMMARY stuck=5 recovered=4 persistent=1 near=5 mid=0 far=0 blockedMoves=0
MOVE_SUMMARY stuck=0 recovered=0 persistent=0 near=0 mid=0 far=0 blockedMoves=0
```

对比修复前（6 回合累计）：

```text
stuck=69 recovered=68 persistent=1
```

现在单回合 `stuck=5`，且 NPC 出现在通道内、贴地站立，不再穿墙。

### 边界

- **没有导航网格**。绕行是局部方向采样，凹形障碍（U 型墙）仍可能卡住，
  会记录为 `PERSISTENT_STUCK`。
- **台阶**：碰撞盒从脚底开始，超过 24 单位的台阶上不去。
- **性能**：正常直走 1 次 box trace + 1 次地面 trace；
  被挡时最多 5 次 box trace。4 NPC × 4 tick/s 仍在预算内。

### 同时修复

`examples/basic_npc/build.ps1` 把产物名从 `npcbasic.vjs_c` 改成
`npc_bootstrap.vjs_c`，和 vmap 里 `point_script` 的 `cs_script` 对齐。
之前名字不匹配，示例的脚本根本没加载。
### 同类问题：工坊 item 的 addoninfo 和脚本

修 `basic_npc` 时顺带审查了 5 个已发布的 NPC 工坊 item，发现两个更严重的问题：

| 问题 | 影响 |
|---|---|
| 4 个 addoninfo.txt 是空 `{}` | 没有 `maps` 声明，工坊菜单无法确定地图 |
| dust2 的 `dynamicbo.vjs_c` 只有 30KB（纯动态炸弹） | 不含 NPC，被测试覆盖了 64KB 的合体版本 |

修复：

```text
dynamic_bomb         addoninfo 恢复 maps=["de_dust2"]
                    脚本换成 64233 字节的 NPC + 动态炸弹版本
dynamic_bomb_mirage  addoninfo 恢复 maps=["de_mirage"]
dynamic_bomb_inferno addoninfo 恢复 maps=["de_inferno"]
dynamic_bomb_office  addoninfo 恢复 maps=["cs_office"]
dynamic_bomb_italy   addoninfo 恢复 maps=["cs_italy"]
```

dust2 实测：

```text
[InputService] execing maps/de_dust2.cfg
[cs_script] [npc] agents 4/4
[cs_script] [npc] behavior registered: aggressive
[cs_script] [npc] installed
[cs_script] [npc] scheduler started (0.25s)
```

### 新增检查器

`scripts/check-examples.ps1`：

```text
Source   vmap 的 cs_script 引用
Build    对应 .vjs_c 是否在 addon 里
Package  addon/maps 是否有 .vpk
Runtime  不检查，PASS 不等于实机验证
```

```text
ok      basic_npc      scripts/vscripts/build/npc_bootstrap.vjs  (45 KB)
ok      basic-hud      scripts/vscripts/build/huddemo.vjs        (25 KB)
ok      basic-weapon   scripts/vscripts/build/weapondemo.vjs     (10 KB)
ok      combined-demo  scripts/vscripts/build/arena.vjs          (80 KB)

examples checked: 4, errors: 0, warnings: 2
```

`advanced-npc` 和 `hello-npc` 没有 maps 目录（纯代码示例），记 WARN。

**这条检查的价值**：`basic_npc` 曾经「构建成功、addon 打包成功、文档有数据」，
但 vmap 指向的脚本名和产物名不一致，游戏里根本没加载。
BUILD CHECK PASS 不再被当成 RUNTIME VERIFIED。
## 33. CD-03-A：NPC 死亡 → HUD 计数

用 RCON 从外部执行 VScript cheat 命令，同一回合内连续击杀四个 NPC：

```text
[cs_script] [npc] death slot 0 (command)
[cs_script] [npc] cleanup slot 0 (command)
[cs_script] [arena] 1 npc down, survivors 3, kills 1
[cs_script] [npc] death slot 1 (command)
[cs_script] [arena] 1 npc down, survivors 2, kills 2
[cs_script] [npc] death slot 2 (command)
[cs_script] [arena] 1 npc down, survivors 1, kills 3
[cs_script] [npc] death slot 3 (command)
[cs_script] [arena] 1 npc down, survivors 0, kills 4
```

验证到的：

| 项 | 结果 |
|---|---|
| NPC 死亡状态转换 | ✅ `death` → `cleanup` |
| survivors 递减 | ✅ 4→3→2→1→0 |
| 每次只减一（不重复扣减） | ✅ 每行 `1 npc down` |
| kills 累加 | ✅ 1→2→3→4 |
| HUD 更新链路 | ✅ 日志来自 `refreshStatus` |
| 多个 tick 钩子互不覆盖 | ✅ `npcOnTick` 与 NPC 调度共存 |

### 修复的两个 bug

**1. `SetThink` 是单回调**

```text
NPC 的 scheduler 占了 Instance.SetThink
Mod 层再注册一个 → 覆盖，静默
```

现在 Mod 用 `npcOnTick(interval, fn)`，挂在 NPC 调度器后面。

**2. `npcExternalTicks` 定义在错误的文件**

第一次实现时把 `const npcExternalTicks = []` 放进了 `state.js`，
但 `state.js` 里根本没有那一行（替换没生效），运行时抛：

```text
Unhandled Promise Rejection
ReferenceError: npcExternalTicks is not defined
    at npcOnTick (...)
```

脚本在 `npcOnTick` 处就中断了，`OnActivate` 都没注册，所以日志里只有
`[arena] ready`（来自更早的加载？）—— 不，是 `[npc] agents` 之后就没有 arena 了。

修正后 `npcOnTick` 正常注册，钩子每 0.5 秒执行。

### RCON 工具

`scripts/rcon.ps1`：Source RCON 的最小实现（认证 + 执行命令 + 读响应）。
用于从外部驱动 VScript 的 cheat 命令，不需要人工操作游戏。

RCON 地址不是固定的：本机实测监听在 VPN 网卡（`10.123.45.164:27015`），
`127.0.0.1` 连不上。
## 34. CD-06 / CD-10：菜单与连续回合

### CD-06：聊天命令打开菜单

RCON 执行 `say !arena`，HUD 的聊天处理器收到后打开菜单：

```text
[hud] chat player=slot 0 text='!arena'
[hud] open arena slot 0 capture=true timeout=20s
```

截图确认菜单渲染：

```text
ARENA
[RESTART] [CLOSE]
```

菜单显示在屏幕上方，两个按钮可点击（`hudOnClick` 已验证）。

### CD-10：连续三回合

```text
[arena] round end, kills=0
[arena] round start
[arena] round end, kills=0
[arena] round start
[arena] round end, kills=0
[arena] round start
```

三回合的 `round start` / `round end` 都正常触发，没有重复初始化，
没有残留状态。

### 修掉的一个误计

第一版 CD-10 每回合都出现：

```text
[arena] round end, kills=0
[arena] 4 npc down, survivors 0, kills 4
```

原因：`npcOnRoundEnd()` 一次性清理所有 NPC，`refreshStatus` 在下一拍
看到 `alive 0 < lastAlive 4`，把它当成四次击杀。

修法：

```js
Instance.OnRoundEnd(() => {
    arena.state = "ended";
    arena.lastAlive = 0;   // 清理不是击杀
    npcOnRoundEnd();
    ...
});
```

并且 `refreshStatus` 只在 `state === "fighting"` 时累计击杀。
## 35. L4 稳定性：十回合

`mp_roundtime 0.25` 加速回合，连续跑十个完整回合：

```text
round start lines: 10
round end lines:   10
arena ready:       1
hud installed:     1
hook total fixed:  1

npc_status: runtime=RUNNING sel=40 mov=1342 stk=17 atk=98 dead=40 clean=40
```

| 检查项 | 结果 |
|---|---|
| 回合完整性 | ✅ 10 个完整回合 |
| `round start` 每回合一次 | ✅ 10 次 |
| `round end` 每回合一次 | ✅ 10 次 |
| arena 初始化不重复 | ✅ `ready` 只出现 1 次 |
| HUD 不重复安装 | ✅ `installed` 只出现 1 次 |
| tick 钩子不增长 | ✅ `total=1` 固定 |
| NPC 每回合 4/4 生成清理 | ✅ `dead=40` `clean=40`（10×4） |
| 最终状态一致 | ✅ `hp=60`（新配置） |

### 关于 error 统计

第一版脚本把 76 行都算成 error，实际全是引擎噪音：

```text
[ResourceSystem] Failed loading resource "panorama/images/icons/ui/custom.vsvg_c"
[RenderPipelineCsgo] ERROR! Cannot load RenderingPipelineCsgoDeveloperMode resource manifest
"Wolf<3><BOT><TERRORIST>" OnPreResetRound => CTMDBG
```

没有一行来自 `[cs_script]`。检查器改成只匹配 `[cs_script]` 开头的错误。

### 一个卡住数据

`stk=17`（10 回合），平均每回合 1.7 次卡住，都会被 `stuckCooldown` 恢复。
这是局部绕行的已知代价，不是泄漏。

### 脚本 bug

报告路径变量和内容变量重名（`$Report` / `$report`，PowerShell 不区分大小写），
导致 `WriteAllLines` 把内容数组当路径，抛 `PathTooLongException`。
已改名 `$ReportPath`。

## 36. NPC 生成位置（用户反馈）

用户反馈「NPC 没模型，打不到」。

原因：`npcPlaceAll` 直接用玩家的 `z`：

```js
const pos = { x: ..., y: ..., z: base.z };
```

玩家在二楼 → NPC 悬空；在坡上 → 埋地里；配合 400 半径 → 在墙后。

修法：

```js
pos.z = npcGroundZ(a, pos);   // 和移动用同一个向下 trace
npcLog("place slot " + a.slot + " at " + x + "," + y + "," + z);
```

arena 的 `spawnRadius` 从 400 改成 200。

这是第三类「机制对但玩家用不了」的问题：

1. `basic_npc` 脚本没加载（引用不一致）
2. HUD 数字不变（数值设计，150 血六枪）
3. NPC 打不到（生成位置没贴地）

前两个是构建/配置，第三个是生成逻辑。共同点是：**验证只到「代码执行了」，没到「玩家能看见并使用」**。
## 37. 移动修复：法线余量、无地面状态、HUD 频率

### FIX-1 撞墙后的越界推进

`npcSteer` 原来返回「碰撞点 + 剩余位移的 20%」：

```js
x: best.end.x + (self.x + dirX * step - best.end.x) * 0.2
```

`best.end` 是 trace 的碰撞点，沿原方向再走 20% 在斜墙上会进墙。
现在沿碰撞法线反方向退 0.25 单位：

```js
const n = best.normal || { x: 0, y: 0, z: 0 };
return { x: best.end.x - n.x * 0.25, y: best.end.y - n.y * 0.25, z: self.z };
```

trace 没有可靠法线时退回碰撞点本身，不自行推算。

### FIX-2 无地面命中

`npcGroundZ` 原来在向下 trace 没命中时返回原 z，看起来像「贴地成功」。
现在返回 `null`：

- `npcMoveTowards`：保持当前高度（悬空），不假装贴地
- `npcPlaceAll`：保留玩家高度

**能力边界**（已写进代码注释）：

- 向下 trace 距离 160，超过这个落差不检测
- 多层地形不保证选对层级
- 不做重力，落差内会瞬移到地面

### FIX-3 HUD 刷新频率

arena 的 HUD 从 0.5 秒改成 1 秒；超时检查仍 0.5 秒（`hudTick`）。
`hudText` 有缓存，值不变不写。

### FIX-4 `hudClose` 的冗余判断

删除当前 session 后再遍历找「还有谁开着」没有意义 —— 剩下的任何一个都是。
改成 `Object.keys(sessions).length > 0`。

### 已知局限（不修）

`stuck=17`（10 回合）是局部绕行的代价，不引入绕行记忆：

- 记忆会引入方向状态、失效和振荡
- `stuckCooldown` 已经能恢复
- 文档写明「无导航网格，复杂障碍可能局部卡滞」