# API 参考

框架对外暴露的全部接口。`v1.0.0`。

所有函数在 `dist/npc_core.vjs` 里，拼接进你的脚本后直接可用，不需要 import。

---

## 生命周期

### `npcInstall()`

注册事件回调（`OnBulletImpact`、cheat 命令、`OnScriptReload`）。

**幂等**：重复调用直接返回，不会重复注册。不调用它 `npcSetup` 会自动调用。

```js
npcInstall();
```

### `npcSetup(config) → npcConfig`

装配入口：应用配置 → 找实体 → 装事件 → 启动调度。

```js
npcSetup({
    slots: 4,
    slotsConfig: { 0: { maxHealth: 500 } },
});
```

重复调用会重新应用配置，但不会重复创建 agent。

### `npcOnRoundStart()`

摆放所有 NPC 到玩家周围、重置血量和状态、把运行状态设为 `RUNNING`。

**幂等**：重复调用只会重新摆放，不会生成第二批实体（实测验证过）。

### `npcOnRoundEnd()`

打印统计、杀死所有 NPC、把运行状态设为 `ROUND_END`。

**幂等**：重复调用不会重复计数。

### `npcStatus() → string`

返回一行统计：

```text
sel=12 mov=269 blk=0 tgt=35 stk=8 atk=42 dmg=196 kill=1 dead=4 clean=4 hit=6 relink=4
```

| 字段 | 含义 |
|---|---|
| `sel` | 进入过 CHASE 的次数 |
| `mov` | 执行的移动步数 |
| `blk` | 因距离过近被跳过的移动 |
| `tgt` | 目标切换次数 |
| `stk` | 卡住次数 |
| `atk` | 攻击次数 |
| `dmg` | 造成的总伤害（实际生效值） |
| `kill` | 击杀数 |
| `dead` | 死亡次数 |
| `clean` | 清理次数 |
| `hit` | 被子弹命中的次数 |
| `relink` | 实体重新绑定次数 |

### `npcKillAll(reason)`

立即杀死所有存活 NPC。`reason` 会写进日志。

---

## 资源绑定

### `npcBootstrap(config) → { slots, valid, errors }`

**只做实体查找**，不初始化 NPC。

```js
npcBootstrap({ prefix: "npc_slot_", count: 4 });
// { slots: [{index, name, ent}], valid: true, errors: [] }

npcBootstrap({ names: ["guard_a", "guard_b"] });
// 显式命名，忽略 prefix/count
```

| 参数 | 默认 | 说明 |
|---|---|---|
| `prefix` | `npcConfig.namePrefix` | 实体名前缀 |
| `count` | `npcConfig.slots` | 数量 |
| `names` | `[]` | 显式名列表，优先于 prefix+count |

**失败不抛异常**，返回 `valid: false` 和逐条 `errors`：

```text
missing:nope_a
duplicate:guard_ax2
invalid:guard_b
```

---

## 行为

### `npcRegisterBehavior(name, think) → boolean`

注册一个行为函数。同名覆盖（后注册的赢）。

```js
npcRegisterBehavior("guard", (agent, ctx) => {
    const target = ctx.findNearestTarget(agent, 800);
    if (!target) { ctx.idle(agent); return; }
    ctx.chase(agent, target);
    ctx.moveTo(agent, target);
});
```

返回 `false` 表示名字非法或 `think` 不是函数（不抛异常）。

**注册时机**：必须在 `npcSetup()` 之前或用同名覆盖 —— `npcSetup` 里会注册默认的 `aggressive`。

### `npcGetBehavior(name) → fn | null`

取已注册的行为，不存在返回 `null`。用于调试和检查。

### `npcListBehaviors() → string[]`

列出所有已注册的行为名。

### 行为函数签名

```js
function think(agent, ctx) { ... }
```

每 `tickInterval`（默认 0.25 秒）调用一次。必须快速返回：不要循环、不要 await、不要注册回调。

**未知行为名**：`slotsConfig[slot].behavior` 写了一个没注册的名字时，
回落到 `aggressive`，并打一行日志。

---

## 动画

### `npcPlayAnim(agent, seq, loop)`

给实体发 `SetAnimation` / `SetAnimationLooping` 输入。

```js
npcPlayAnim(agent, "run_all", true);    // 循环
npcPlayAnim(agent, "die", false);       // 播一次
```

`seq` 为假值时不做事。同名序列不会重复发送。
序列名不存在时引擎会打印 `no sequence named: <seq>`。

---

## 配置项

`npcSetup(config)` 接受下列字段，未写的用默认值。

### 基础

| 字段 | 默认 | 说明 |
|---|---|---|
| `slots` | `4` | 槽位数量 |
| `namePrefix` | `"npc_slot_"` | 实体名前缀 |
| `slotNames` | `[]` | 显式实体名，优先于 prefix+count |
| `tickInterval` | `0.25` | AI 更新间隔（秒） |
| `debug` | `false` | 打详细日志 |

### 移动

| 字段 | 默认 | 说明 |
|---|---|---|
| `speed` | `110` | 每秒移动单位数 |
| `sightRange` | `1400` | 索敌半径 |
| `waypointMax` | `200` | 单个航点最大距离 |
| `waypointRefresh` | `0.5` | 航点重算间隔 |
| `minSpacing` | `56` | NPC 之间的最小间距 |
| `stuckTimeout` | `6` | 多少秒无进展判定卡住 |
| `stuckMinProgress` | `12` | 少于这个进步量不算进展 |
| `stuckCooldown` | `2` | 卡住后暂停多久 |
| `spawnRadius` | `320` | 回合开始时围绕玩家摆放的半径 |

### 战斗

| 字段 | 默认 | 说明 |
|---|---|---|
| `attackEnabled` | `true` | 是否允许攻击 |
| `attackRange` | `80` | 攻击距离 |
| `attackDamage` | `6` | 每次攻击伤害 |
| `attackCooldown` | `2.5` | 攻击间隔（秒） |
| `maxHealth` | `100` | 血量 |
| `bulletDamage` | `25` | 每颗命中子弹造成的伤害（简化模型） |
| `targetBots` | `false` | 是否把 BOT 也当目标 |

### 动画

| 字段 | 默认 | 说明 |
|---|---|---|
| `anim.idle` | `null` | 待机序列名 |
| `anim.chase` | `null` | 移动序列名 |
| `anim.attack` | `null` | 攻击序列名 |
| `anim.die` | `null` | 死亡序列名 |

留 `null` 不播动画。

### 每槽位覆盖

```js
slotsConfig: {
    0: { maxHealth: 500, speed: 70, attackDamage: 20, behavior: "guard" },
    1: { maxHealth: 60,  speed: 150 },
}
```

可覆盖：`maxHealth` / `speed` / `sightRange` / `attackRange` /
`attackDamage` / `attackCooldown` / `behavior`。

未写的字段回落到全局值。

### 其他

| 字段 | 默认 | 说明 |
|---|---|---|
| `deadZ` | `-4096` | 死亡后移到这个高度 |
| `relinkRetryInterval` | `2` | 实体丢失后多久重试 |
| `behavior` | `"aggressive"` | 默认行为名 |

---

## 调试命令

需要 `sv_cheats 1`。

| 命令 | 作用 |
|---|---|
| `npc_status` | 打印统计 + 每个槽位的状态/血量/绑定代次 |
| `npc_kill` | 杀死第一个存活 NPC |
| `npc_relink` | 强制立即重绑所有实体 |
| `npc_reset` | 全部杀死并重新摆放 |

---

## 版本

框架版本和 API 版本是两回事：

```js
npcGetVersion();     // "1.1.0"  每次发布都会变，包括 bugfix
npcGetApiVersion();  // 1        只在公开接口不兼容时才 +1
```

第三方 addon 应该检查 **API 版本**，不是框架版本：

```js
if (!npcRequireApi(1)) {
    throw new Error("NPC Framework API too old");
}
npcSetup({ slots: 4 });
```

检查必须放在 `npcSetup()` **之前** —— 否则 Core 可能已经创建了部分实体才发现不兼容。

构建产物的第一行也带了版本：

```text
// CS2 NPC Framework — runtime 1.1.0 (api 1)
```

## 版本兼容

`v1.0.0` 的 API 视为稳定。破坏性变更会提升次版本号并在 `CHANGELOG.md` 说明。

已知不稳定：

- agent 对象结构（`agent.hp`、`agent.stats` 等）可能增删字段，
  跨版本热重载不做结构迁移（会重建 agent）
- `ctx` 的方法集合可能增加，但不会移除

---

## 运行时配置（v1.5）

不改代码调整参数，用 cheat 命令写入 addon 存档：

```text
npc_config {"speed":150,"maxHealth":200}
```

- 写入后**下一个回合开始**生效（`npcOnRoundStart` 之后）
- `npcSetup` 的加载顺序：**存档配置 → 调用方传入的 config**，后者覆盖前者
- `npc_config_clear` 清空存档

校验：写错类型会被拒绝，不会污染运行中的配置。

```text
npc_config {"speed":"fast"}
[npc] npc_config rejected -> speed: expected a positive number
```

可配置字段见上面的「配置项」一节。`slotsConfig` 也可以整体覆盖：

```text
npc_config {"slotsConfig":{"0":{"maxHealth":500,"behavior":"guard"}}}
```

**注意**：存档是每个 addon 共享的一串字符（上限 1 MiB），框架用 `npc:` 前缀隔离，
所以同一个 addon 里的其它脚本也能用自己的前缀共存。