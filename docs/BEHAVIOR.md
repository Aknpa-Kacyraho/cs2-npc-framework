# 写自己的 NPC 行为

框架只提供机制（实体绑定、tick、生命周期、伤害、移动工具），**不规定玩法**。
「发现即追、进入范围就打」只是注册进来的一个默认行为，叫 `aggressive`。

## 最小例子

```js
npcRegisterBehavior("pacifist", (agent, ctx) => {
    ctx.idle(agent);
});

npcSetup({ slots: 4, slotsConfig: { 2: { behavior: "pacifist" } } });
```

slot 2 会站着不动、不攻击，其余三个照常。

## 行为函数签名

```js
function myBehavior(agent, ctx) { ... }
```

每 **0.25 秒**调用一次（`tickInterval`）。必须快速返回：

- 不要在里面 `while` 循环
- 不要 `await`
- 不要注册事件回调
- 不要抛异常（抛了会被捕获并记录，但这一拍就废了）

## `agent` 里有什么

| 字段 | 说明 |
|---|---|
| `agent.slot` | 槽位序号 |
| `agent.name` | 实体名（`npc_slot_0` 或显式传入的名字） |
| `agent.ent` | 实体句柄，用前必须 `IsValid()` |
| `agent.state` | `IDLE` / `CHASE` / `ATTACK` / `DEAD` / `CLEANUP` |
| `agent.hp` | 当前血量 |
| `agent.stats` | 这个 agent 的数值：`maxHealth` / `speed` / `sightRange` / `attackRange` / `attackDamage` / `attackCooldown` / `behavior` |
| `agent.target` | 你上一次设的目标 |
| `agent.stuckUntil` | 卡住冷却结束时间（框架管，别改） |
| `agent.anim` | 当前动画序列（框架管，别改） |

自定义字段可以直接挂上去，跨拍保留：

```js
if (!agent.home) agent.home = agent.ent.GetAbsOrigin();
```

## `ctx` 里有什么

| 方法 | 作用 |
|---|---|
| `ctx.findNearestTarget(agent, range?)` | 返回最近的合法目标，或 `null` |
| `ctx.distanceTo(agent, target)` | 水平距离，失败返回 `-1` |
| `ctx.moveTo(agent, target)` | 朝目标走一步 |
| `ctx.moveToPoint(agent, {x,y,z})` | 朝坐标走一步 |
| `ctx.retreatFrom(agent, target, distance)` | 朝反方向走 |
| `ctx.attack(agent, target)` | 攻击（内置冷却） |
| `ctx.chase(agent, target)` | 标记为追击状态（影响动画） |
| `ctx.idle(agent)` | 回到待机 |
| `ctx.log(msg)` | 打日志 |

`ctx` 在每次调用时刷新，**不要把它存起来跨拍使用**。

## 三个可直接抄的例子

### 守卫：不离开岗哨

```js
npcRegisterBehavior("guard", (agent, ctx) => {
    if (!agent.home) agent.home = agent.ent.GetAbsOrigin();

    const target = ctx.findNearestTarget(agent, 900);
    if (!target) {
        // 没目标就回岗
        if (ctx.distanceTo(agent, agent.ent) >= 0) {
            const d = Math.sqrt(
                Math.pow(agent.ent.GetAbsOrigin().x - agent.home.x, 2) +
                Math.pow(agent.ent.GetAbsOrigin().y - agent.home.y, 2)
            );
            if (d > 120) ctx.moveToPoint(agent, agent.home);
            else ctx.idle(agent);
        }
        return;
    }

    // 离岗太远就放弃追击
    const homeDist = ctx.distanceTo(agent, target);
    if (homeDist > 500) { ctx.moveToPoint(agent, agent.home); return; }

    if (ctx.distanceTo(agent, target) <= agent.stats.attackRange) {
        agent.state = "ATTACK";
        ctx.attack(agent, target);
    } else {
        ctx.chase(agent, target);
        ctx.moveTo(agent, target);
    }
});
```

### 巡逻：沿路点走

```js
npcRegisterBehavior("patrol", (agent, ctx) => {
    if (!agent.patrol) agent.patrol = { points: [], index: 0 };

    const target = ctx.findNearestTarget(agent, 700);
    if (target) {
        ctx.chase(agent, target);
        ctx.moveTo(agent, target);
        return;
    }

    if (agent.patrol.points.length === 0) { ctx.idle(agent); return; }

    const point = agent.patrol.points[agent.patrol.index];
    if (ctx.distanceTo(agent, { GetAbsOrigin: () => point }) < 80) {
        agent.patrol.index = (agent.patrol.index + 1) % agent.patrol.points.length;
        return;
    }
    ctx.moveToPoint(agent, point);
});
```

路点从哪来？自己填，或者读地图实体：

```js
npcRegisterBehavior("patrol", (agent, ctx) => {
    if (!agent.patrol) {
        const markers = Instance.FindEntitiesByName("patrol_point_*");
        agent.patrol = {
            points: markers.map((m) => m.GetAbsOrigin()),
            index: 0,
        };
    }
    // ...
});
```

### 逃跑：血少了就跑

```js
npcRegisterBehavior("coward", (agent, ctx) => {
    const target = ctx.findNearestTarget(agent);
    if (!target) { ctx.idle(agent); return; }

    if (agent.hp < agent.stats.maxHealth * 0.3) {
        ctx.retreatFrom(agent, target, 400);
        return;
    }

    if (ctx.distanceTo(agent, target) <= agent.stats.attackRange) {
        agent.state = "ATTACK";
        ctx.attack(agent, target);
    } else {
        ctx.chase(agent, target);
        ctx.moveTo(agent, target);
    }
});
```

## 状态 vs 行为

不要把所有逻辑塞进 `agent.state`。现在的状态只表达**生命周期阶段**：

```text
IDLE / CHASE / ATTACK   ← 表现层（影响动画）
DEAD / CLEANUP          ← 生命周期（框架管，不能自己设）
```

「巡逻」「守卫」「逃跑」是**行为模式**，用 `behavior` 字段区分，不要新增状态枚举。

## 换掉默认行为

```js
npcRegisterBehavior("aggressive", myOwnAggressive);
```

后注册的覆盖先注册的。框架在 `npcInstall()` 时注册默认的 `aggressive`，
所以你的注册要放在 `npcSetup()` 之后、或者直接覆盖同名。

## 按槽位分配

```js
npcSetup({
    slots: 4,
    slotsConfig: {
        0: { behavior: "guard",   maxHealth: 500 },
        1: { behavior: "patrol",  maxHealth: 80 },
        2: { behavior: "coward",  maxHealth: 60 },
        // slot 3 用全局默认 → aggressive
    },
});
```

## 不要让示例污染 Core

判断标准：

- 如果一段逻辑对**所有** NPC 都成立（移动、伤害、tick、绑定）→ 属于 Core
- 只有某一种 NPC 需要（守卫不离开岗哨）→ 属于 Behavior
- 只对某张地图成立（A 点放三个守卫）→ 属于 Example

Core 里出现地图名、区域名、具体 NPC 类型，就是越界了。
