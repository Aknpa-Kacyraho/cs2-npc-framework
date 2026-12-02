# cs_script API 笔记

来源：本地 `content/csgo_addons/cs_script_demo/maps/scripts/point_script.d.ts`（CS2 1.42.0.1）
+ [CS2OpenDev 运行时语义](https://cs2opendev.github.io/CS2OpenDev-Docs/scripting/guides/runtime-semantics)
+ 本项目实机验证。

标 **[实测]** 的是我们自己跑过；**[声明]** 只在类型文件里有；**[社区]** 来自社区文档。

> 注意：网上大量 "vScript" 文档是 **Garry's Mod 的 Lambda vScript**（`lambda_script/point_script`），
> API 名字相似但不是一套东西。CS2 的入口是 `cs_script/point_script`，以本地 `.d.ts` 为准。
> GMod 有 `Instance.SimpleTimer` / `CreateTimer`，**CS2 没有**。

## 1. 生命周期

| API | 说明 |
|---|---|
| 顶层代码 | `point_script` 实体 spawn 时执行一次 |
| `Instance.OnActivate(cb)` | 实体激活后调用，脚本重载后也会再调 |
| `Instance.OnScriptReload({before, after})` | tools 模式保存脚本时，`before` 返回值传给 `after`，可保留状态 |
| `Instance.OnScriptInput(name, cb)` | 映射到地图脚本输入 `RunScriptInput` |

**每个 `point_script` 是隔离的**：各自的 `Instance`、全局变量、实体对象。同图两个脚本不共享状态。

## 2. 时间与调度

| API | 状态 | 备注 |
|---|---|---|
| `Instance.GetGameTime(): number` | [实测] | 游戏时间（秒）。**没有 `GetTime()`** |
| `Instance.SetThink(cb)` | [实测] | 每个脚本只保留**一个**回调 |
| `Instance.SetNextThink(time)` | [实测] | 绝对时间，回调前自动清除，必须自己重排 |
| `Instance.QueueAfterThinks(cb)` | [实测] | 本 tick 所有实体 think 后执行一次，可链式，**每 tick 上限 1024 个** |
| `await Instance.Delay(sec)` | [声明] | 返回 Promise |
| `Instance.SimpleTimer` / `CreateTimer` | ❌ | **CS2 没有**，那是 GMod 的 |

最小 tick：

```js
Instance.SetThink(think);
Instance.SetNextThink(Instance.GetGameTime() + 0.25);

function think() {
    step();
    Instance.SetNextThink(Instance.GetGameTime() + 0.25);   // 不写就停
}
```

坑：`GetTime` 拼错不报错，只在"排下一次"时抛 `TypeError`，表现是"SetThink 不触发"。

`QueueAfterThinks` **只能做一次性延迟，绝不能自排队当循环**。

```js
// ✗ 错误：服务器会失去响应
function loop() { step(); Instance.QueueAfterThinks(loop); }

// ✓ 正确：用 SetThink 做常驻循环
Instance.SetThink(think);
function think() { step(); Instance.SetNextThink(Instance.GetGameTime() + 0.25); }
```

实测（2026-12-02）：用自排队写法，游戏连续两次在 60 秒内未响应。
原因是"队列处理中新增的回调会在同一 tick 继续执行"，自排队会跑满每 tick 的
1024 个回调预算，把服务器 CPU 打满。

一次性用法（例如等一 tick 让实体状态稳定）是安全的。

## 3. 实体

| API | 状态 | 备注 |
|---|---|---|
| `Instance.FindEntityByName(name)` | [声明] | 返回第一个或 `undefined`，支持 `*` 通配 |
| `Instance.FindEntitiesByName(name)` | [声明] | 返回数组 |
| `Instance.FindEntityByClass(cls)` | [声明] | |
| `Instance.FindEntitiesByClass(cls)` | [声明] | |
| `Entities.FindByClass(name)` | [实测] | 老 API，返回数组；空数组是 truthy，判断用 `.length` |
| `Entities.FindByName(name)` | [实测] | 同上 |
| `Entities.Spawn([...])` | [实测] | **不能**创建 `npc_*` / `point_script`，报 `bad classname` |
| `ent.Teleport({position, angles, velocity})` | [实测] | **没有 `SetAbsOrigin`** |
| `ent.IsValid()` | [实测] | 跨 tick 持有的引用必须每次检查 |
| `ent.GetClassName()` / `GetName()` | [实测] | |
| `ent.FireInput({input, value})` | [声明] | 等价于 `EntFireAtTarget` |
| `Instance.EntFireAtTarget({target, input, value, delay, activator, caller})` | [实测] | 无延迟返回是否接受；有延迟返回 `undefined` |
| `Instance.EntFireAtName({name, input, ...})` | [声明] | 同上，按名字匹配 |

**实体对象是稳定的**：同一实体的两个变量 `===`，挂在对象上的属性下次取还在。
但实体可能被删掉，跨 tick 必须 `IsValid()`。

**坑：把实体 `Teleport` 到地图外（z=-4096）后 `IsValid()` 变 false，实体本身还在。**
必须用 `FindEntitiesByName` 重新绑定，否则句柄永久失效。

## 4. 玩家

| API | 状态 | 备注 |
|---|---|---|
| `CSPlayerPawn.GetPlayerController()` | [实测] | |
| `CSPlayerController.IsBot()` | [实测] | **`IsBot()` 只在 controller 上，pawn 上没有** |
| `CSPlayerController.GetPlayerPawn()` | [声明] | |
| `pawn.IsAlive()` / `GetHealth()` / `SetHealth()` | [实测] | |
| `pawn.TakeDamage({damage, attacker, inflictor})` | [实测] | 走正常伤害流程，返回**实际生效**伤害 |
| `Instance.GetAllPlayerControllers()` | [声明] | |
| `Instance.GetPlayerController(slot)` | [声明] | |

在 pawn 上调用 `IsBot()` 会抛异常，被 try/catch 吞掉后表现为"所有 BOT 都是真人"。

## 5. 伤害与事件

| API | 状态 | 备注 |
|---|---|---|
| `Instance.OnBulletImpact({weapon, position, hitEntity})` | [实测] | 每颗子弹每次命中（含穿透），`hitEntity` 是实体 |
| `Instance.OnPlayerDamage({player, attacker, health})` | [实测] | 伤害**之后**，`health` 是实际损失 |
| `Instance.OnModifyPlayerDamage(cb)` | [声明] | 伤害**之前**，可返回 `{damage}` / `{damageFlags}` / `{abort:true}` |
| `Instance.OnPlayerKill({player, attacker, inflictor, weapon})` | [声明] | |
| `Instance.OnGunFire({weapon})` | [声明] | 每次开火一次（霰弹枪多颗弹丸也只一次） |
| `Instance.OnGrenadeThrow` / `OnGrenadeBounce` | [声明] | |

**没有通用游戏事件监听器**，`OnGameEvent` 已被移除。没有对应 hook 的事件拿不到。

`OnBulletImpact` 能不能命中 prop，取决于 `solid`：`solid 0` 打不中，`solid 2` 可以 **[实测]**。

## 6. 动画

`cs_script` **没有** `SetAnimation` / `SetSequence` / `SetBodygroup` 方法。
动画只能通过实体输入：

```js
Instance.EntFireAtTarget({ target: ent, input: "SetAnimationLooping", value: "run_all" });
```

可用输入（从 `gm_bigcity` 沙盒的调用统计里提取）：

```text
SetAnimation            播一次
SetAnimationLooping     循环播
SetAnimationNotLooping  明确不循环
SetIdleAnimationLooping 待机循环
SetPlaybackRate         播放速度
SetBodyGroup            身体部位
SetMaterialGroup        材质组
```

序列名对不上时会打印：

```text
Dynamic prop <name> (model <path>): no sequence named: <seq>
```

`vmdl_c` 里的序列名是哈希存储，读不出明文，只能试。

## 7. 命令与日志

| API | 状态 | 备注 |
|---|---|---|
| `Console.Log(text)` | [实测] | 写服务器控制台 |
| `Console.ServerCommand(cmd)` | [实测] | 单条 ≤1024 字节 |
| `Console.ClientCommand(slot, cmd)` | [声明] | |
| `Console.RegisterCheatCommand(name, cb)` | [声明] | 需要 `sv_cheats 1`，全局最多 256 条 |
| `Console.GetConvarBoolean/Number/String(...)` | [声明] | convar 不存在返回 `undefined` |

`Instance.Msg` / `Instance.ServerCommand` 已废弃，用 `Console` 上的同名方法。

**日志不落盘时**，`Console.ServerCommand("say ...")` 可以把状态发到客户端聊天 **[实测]**。

## 8. 追踪

| API | 状态 |
|---|---|
| `Instance.TraceLine({start, end, mask, ignoreEntity, ignorePlayers})` | [声明] |
| `Instance.TraceBox({..., mins, maxs})` | [声明] |
| `Instance.TraceSphere({..., radius})` | [声明] |
| `Instance.TracePlayer` | [声明] |
| `Instance.TraceBullet` | [声明] | 返回命中列表 |

`TraceMask` 枚举控制命中什么。局部避障就靠 `TraceLine`。

## 9. 资源与存档

| API | 状态 | 备注 |
|---|---|---|
| `Instance.Precache({resources: [...]})` | [声明] | 支持 `.vmdl` / `.vpcf` / `.vmat` / `.vsnd`，返回可轮询的 handle |
| `Instance.GetSaveData()` / `SetSaveData(str)` | [声明] | **每张图共享 1 MiB**，每次写同步落盘，别每 tick 写 |
| `Instance.DebugScreenText/Line/Box` | [声明] | 只在开发环境生效，不要用来做玩法 |

## 10. 模型与渲染

| API | 状态 | 备注 |
|---|---|---|
| `ent.SetModel(path)` | [实测] | 只能加载 map manifest 里的模型，否则客户端 `ACCESS_VIOLATION` |
| `ent.SetModelScale(n)` | [实测] | |
| `ent.SetColor(c)` | [实测] | 对道具模型安全 |
| `ent.Glow(c)` / `Unglow()` | [实测] | 对**人形模型**会渲染成巨大红色 `ERROR`，不要用 |

人形模型路径在 `characters/models/<组>/<名>.vmdl`，`models/player/` 下只有 contactshadow。

## 11. 已知不 work

| 尝试 | 结果 |
|---|---|
| `Instance.GetTime()` | `TypeError`，用 `GetGameTime()` |
| `CSPlayerPawn.IsBot()` | 不存在，用 controller |
| `Entities.Spawn("npc_zombie")` 等 | `bad classname` |
| `Entities.Spawn("point_script")` | 创建不出来 |
| `Instance.SimpleTimer` / `CreateTimer` | CS2 没有（GMod 才有） |
| 人形模型 `SetColor`/`Glow` | 红色 ERROR |
| `RunScriptInput` / `OnScriptInput` 当消息总线 | 双向都不触发 |
| `custom_hud_layout` | 打包了但游戏内不显示 |
| dedicated + `customgamemode` 下 VScript | 完全不执行 |
