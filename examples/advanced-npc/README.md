# Advanced NPC — 三种行为组合

这个示例证明一件事：**不改框架源码，只写 behavior，就能做出性格完全不同的 NPC。**

## 三种行为

| slot | 行为 | 特点 |
|---|---|---|
| 0 | `guard` | 守在岗哨 120 单位内，目标离岗哨太远就放弃追击 |
| 1 | `patrol` | 沿 `patrol_point_*` 实体循环走，**完全不追人** |
| 2 | `hunter` | 巡逻，发现目标就追，跟丢后回到巡逻路线 |
| 3 | *(默认)* | `aggressive`，做对照 |

全部用公开 API：`npcRegisterBehavior` + `ctx` + `Instance.FindEntitiesByName`。

## 构建

```powershell
powershell -File examples/advanced-npc/build.ps1
```

生成 `examples/advanced-npc/addon/`（55KB，含编译好的脚本和 bootstrap vmap）。

## 路点

`patrol` 和 `hunter` 读地图里名字匹配 `patrol_point_*` 的实体作为巡逻点。

没有的话会退化成站在出生点（日志里会显示 `patrol points: 0`）。

在自己的地图里放几个 `info_target`，`targetname` 写 `patrol_point_1`、`patrol_point_2`…即可。

## 期望日志

```text
[npc] behavior registered: aggressive
[npc] behavior registered: guard
[npc] behavior registered: patrol
[npc] behavior registered: hunter
[npc] agents 4/4
[advanced] round start, behaviours: aggressive,guard,patrol,hunter
[advanced] slot 0 guarding its post
[advanced] slot 1 patrol points: 0
[advanced] slot 2 found a target, hunting
[npc] attack slot 3 dmg 6 ...
```

## 这个示例想说明什么

框架只提供四件事：

1. 实体绑定（`npcBootstrap`）
2. tick 与生命周期（`npcSetup` / `npcOnRoundStart`）
3. 一组工具（`ctx`）
4. 行为注册表（`npcRegisterBehavior`）

**「守卫不离开岗哨」「巡逻」「发现后追击」都不在框架里** —— 它们是这个示例自己写的。
换一个人来写，可以有完全不同的规则。

## 自己改

```js
// 让 guard 守更小的范围
if (distanceToPoint(agent, agent.home) > 200) { ctx.moveToPoint(agent, agent.home); return; }

// 让 hunter 追得更远
const target = ctx.findNearestTarget(agent, 1500);

// 加一个新行为
npcRegisterBehavior("coward", (agent, ctx) => {
    const t = ctx.findNearestTarget(agent);
    if (!t) { ctx.idle(agent); return; }
    if (agent.hp < agent.stats.maxHealth * 0.3) { ctx.retreatFrom(agent, t, 400); return; }
    if (ctx.distanceTo(agent, t) <= agent.stats.attackRange) { agent.state = "ATTACK"; ctx.attack(agent, t); return; }
    ctx.chase(agent, t);
    ctx.moveTo(agent, t);
});
```

详见 [`docs/BEHAVIOR.md`](../../docs/BEHAVIOR.md)。
