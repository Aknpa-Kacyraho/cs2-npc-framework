# 架构

本文分两部分：**目标架构**（CS2 Mod Framework）和**当前实现**（NPC 模块 v1.x）。

## 0. 目标架构

```text
CS2 Mod Framework
├── Core Runtime     注册机制 / 配置 / 生命周期 / 事件分发 / 日志 / 错误处理
├── NPC Module       实体绑定、行为注册、索敌移动攻击、生命周期
├── Weapon Module    伤害钩子、武器事件、效果注册（未实现）
└── Future Modules   技能、交互、……
```

**Framework** 提供运行时和 API，**Module** 是它的功能单元，**Mod** 是最终产物。
玩家订阅的是 Mod，运行时随 Mod 一起分发。

- 模块边界：[`MODULES.md`](MODULES.md)
- 迁移计划：[`ROADMAP.md`](ROADMAP.md)
- 兼容承诺：[`API-COMPATIBILITY.md`](API-COMPATIBILITY.md)

**最重要的一条**：不要为了复用而提前抽象。NPC 是唯一经过实机验证的模块，
此时提取通用注册系统属于过度设计。

下面的内容全部是**当前实现**（NPC 模块）。

## 1. 启动链路

```text
cs2.exe -disable_workshop_command_filtering
  +map de_dust2
  customgamemode <addon_id>
  nomapvalidation true
        │
        ▼
工坊 addon 挂载（Mounting addon）
        │
        ▼
cfg/maps/de_dust2.cfg          ← 订阅即玩走这条（菜单选中时执行）
        sv_cheats 1
        spawn_group_load <bootstrap_vmap>
        │
        ▼
bootstrap vmap（empty 模板 + prop_dynamic + point_script）
        │
        ▼
point_script → scripts/vscripts/build/<short>.vjs
        │
        ▼
NPC 框架（本仓库）
```

关键点：

- 官方地图没有 `point_script`，所以必须靠 `spawn_group_load` 注入一个带 `point_script` 的 vmap。
- `-disable_workshop_command_filtering` 是必需的；否则 `sv_cheats` 被过滤，`spawn_group_load` 失败。
- 模型必须在 bootstrap vmap 里以 `prop_dynamic` 预置，否则 `SetModel` 会崩客户端。
- **`cfg/maps/<map>.cfg` 是订阅即玩的入口**：玩家从工坊菜单选中 item 时，
  游戏执行 `exec maps/<mapname>.cfg`，而不是 `gamemode_custom_server.cfg`。
- `gamemode_custom_server.cfg` 只在命令行 `customgamemode` 启动时执行，
  **不要**在里面写 `spawn_group_load`，否则两条路径都走时会出现两套 NPC。

## 2. 为什么没有 navmesh

GMod 的 NextBot 依赖引擎的 navmesh。CS2 的 `cs_script` 没有暴露 navmesh 查询 API，也没有 `NavMesh` 模块。

所以本框架的移动是：

```text
航点（最多 200 单位） + 每 tick 前进 speed*dt + 与其他 NPC 保持 56 单位间距
6 秒内没有实质进展 → 进入 2 秒冷却，避免反复撞墙
```

实测 `blocked` 为 0，`stuck` 约 6 次/3 回合。**没有避障、没有绕路**，复杂地形会卡住。
这是已知限制，不是 bug。

后续方向：用 `Instance.TraceLine` 做局部避障（前方有墙就左右试探），
以及在 vmap 里预置 waypoint 实体做图搜索。不要指望完整寻路。

## 3. 状态机

```text
IDLE ──发现玩家──▶ CHASE ──进入攻击范围──▶ ATTACK
  ▲                    │                      │
  └────失去目标────────┴──────────────────────┘
                              │
                          死亡/回合结束
                              ▼
                            DEAD（隐藏到地图外）
```

- 感知：`nearestVisiblePlayer()`，只按距离筛，没有视线检测（CS2 的 trace API 在 `cs_script` 里可用，但示例没接）。
- 攻击：近战，`TakeDamage({ damage })` 走游戏正常伤害流程（护甲/出生保护/死亡判定都在），
  返回实际生效伤害。不要用 `SetHealth` 伪造攻击。
- 死亡：`Teleport` 到 `(0,0,-4096)`，不 `Kill`。

**坑：实体移到地图外后句柄会失效。** `Teleport` 到 z=-4096 之后，下一回合
`ent.IsValid()` 返回 `false`，但实体本身还在。必须用
`Entities.FindByName("npc_slot_" + slot)` 重新绑定句柄，否则 NPC 永远停在 DEAD 状态
（实测表现为第二回合 `NPC_DUPLICATE_DEATH_IGNORED_0`）。

## 4. tick 驱动

只用一种方式：`SetThink` + `SetNextThink`。

```js
Instance.SetThink(think);
Instance.SetNextThink(Instance.GetGameTime() + 0.25);

function think() {
    step(dt);
    Instance.SetNextThink(Instance.GetGameTime() + 0.25); // 不重排就停止
}
```

坑 1：`Instance.GetTime()` **不存在**（正确名字是 `GetGameTime()`）。拼错时 `SetThink`
不报错，只在“排下一次”时抛 `TypeError`，表现就是“回调永远不触发”。

坑 2：**不要用 `QueueAfterThinks` 自排队做循环**。它适合“世界状态稳定后执行一次”，
回调里再排一个会在**同一 tick** 继续执行，跑满 1024 次/tick 的预算，服务器直接失去响应
（实测两次，游戏 60 秒内卡死）。

其余事件：

- `OnRoundStart` / `OnRoundEnd`：重置位置与统计；
- `OnBulletImpact`：玩家子弹打中 NPC，`hitEntity` 带名字；
- `OnScriptReload`：tools 模式改脚本时保留统计与运行状态。

## 5. 生命周期

| 时机 | 行为 |
|---|---|
| 地图加载 | vmap 里的 `prop_dynamic` 出现在世界（位置通常在 0,0,0） |
| `OnRoundStart` | 重置血量/状态，移动到出生点，`npcRunning = true` |
| 回合中 | `CHASE` / `ATTACK` |
| 血量归零 | `DEAD` → 移出世界 → 不再 tick |
| 全部死亡 | AI 暂停（`npcRunning = false`） |
| 回合结束 | `killAll`，全部移出世界 |
| 换图/卸载 | 实体随 vmap 一起卸载 |

## 6. 动画

`cs_script` 没有 `SetAnimation` 方法，动画走实体输入：

```js
Instance.EntFireAtTarget({ target: ent, input: "SetAnimationLooping", value: "run_all" });
```

`npcSetup({ anim: { idle, chase, attack, die } })` 按状态自动切换，
留 `null` 就不播。序列名对不上时引擎会打印
`no sequence named: <name>` —— 这是"名字错了"，不是"机制坏了"。

## 7. 三层结构

```text
NPC Runtime      core/state, util, registry, lifecycle, scheduler
                 通用机制：实体绑定、生命周期、调度、血量
                        ↓
NPC Behavior     systems/targeting, movement, combat, animation, ai
                 怎么行动：找目标、走、打、播动画
                        ↓
NPC Configuration  NPC_DEFAULTS + slotsConfig
                 数值：每个 slot 的血量 / 速度 / 伤害 / 射程
```

加一种 NPC 只需要写 `slotsConfig`，不碰 Runtime：

```js
npcSetup({
    slotsConfig: {
        0: { maxHealth: 500, speed: 70, attackDamage: 20 },  // Boss
        1: { maxHealth: 60, speed: 150 },                    // 快速杂兵
    },
});
```

`npcResolveStats(slot)` 负责把全局默认和 slot 覆盖合并，结果存在 `agent.stats`。
所有系统读 `agent.stats`，不再读全局配置 —— 这样同一张图里可以混不同强度的 NPC。

真正的 Behavior 抽象（PATROL / FLEE / GUARD）留给 v1.1，
现在只有一套"发现即追、进入范围就打"。

## 8. 多人与服务器权威

- 所有 NPC 状态在服务器计算，客户端只看到 `prop_dynamic` 的位置变化。
- 没有客户端预测/插值，所以远处 NPC 的移动会有轻微跳变。
- listen server 下 Host 即服务器；专用服务器未验证。

## 9. 和 Dynamic Bomb 的关系

`examples/dust2_supply` 已被移除。早期的「补给站 + 掩体」原型与本框架无关，
相关代码和文档都不再维护。

NPC 模块是从那个项目里长出来的，但两者现在没有共享代码。
