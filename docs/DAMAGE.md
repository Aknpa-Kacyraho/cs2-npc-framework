# 伤害语义

这份文档说明框架里"伤害"到底是怎么算的，以及它**不等于** CS2 原生武器伤害。

## 两个方向，两套机制

### NPC 打玩家：真实伤害

```js
target.TakeDamage({ damage: npcConfig.attackDamage });
```

`Entity.TakeDamage` 走游戏正常结算：护甲、出生保护、无敌帧、死亡判定全部生效，
返回值是**实际生效**的伤害。

实测（同一发攻击，连续两次）：

```text
[npc] attack slot 0 dmg 0 hp 100   ← 出生保护期，伤害被吃掉
[npc] attack slot 0 dmg 6 hp 94    ← 正常结算
```

所以这个方向可以认为是"真实"的。

### 玩家打 NPC：简化模型

```js
Instance.OnBulletImpact((event) => {
    const a = npcAgentByName(event.hitEntity.GetName());
    if (a) npcDamage(a, npcConfig.bulletDamage, "bullet");
});
```

`bulletDamage` 默认 25，固定值。**这不是真实的武器伤害**，原因：

| 现实 | 框架行为 |
|---|---|
| 不同武器伤害不同 | 全部 25 |
| 爆头有倍率 | 无 |
| 护甲减伤 | 无 |
| 穿透可能命中多个实体 | 每次 `OnBulletImpact` 各扣一次 |
| 霰弹枪多颗弹丸 | 每颗各扣一次 |

`OnBulletImpact` 只提供：`weapon`、`position`、`hitEntity`。
**拿不到** hitgroup、实际伤害值、是否被护甲吸收。

## 为什么不在 VScript 里算真实伤害

CS2 的 `cs_script` 没有 NPC 的伤害结算模型 —— NPC 是 `prop_dynamic`，不是 `CBaseCombatCharacter`。
引擎不会为它计算"这把枪打这个部位掉多少血"。

要真实伤害必须有一条从 CounterStrikeSharp 过来的通道：

```text
CSS 监听 player_hurt / 子弹命中
   ↓ 需要知道"这颗子弹打的是哪个 NPC"
VScript NPC Health System
```

这在 v1.0 不做，属于 v1.2 的 `CSS Damage Bridge`。见文末。

## 想要"打起来更像真枪"的折中

不改代码也能调：

```js
npcSetup({
    maxHealth: 100,
    bulletDamage: 34,   // ≈ 步枪 3 枪死
});
```

想区分武器，可以在 `npcOnBulletImpactEvent` 里读 `event.weapon`：

```js
// 注意：这是近似，不是真实伤害
const data = event.weapon.GetData();
const name = data.GetName();     // 需要自行确认字段
```

**但不要把这种近似写成"真实伤害"**，它只是把固定值换成"按武器分类的固定值"。

## 未来的 CSS 桥接（v1.2，未实现）

```text
CSS 插件
  ├─ 监听 EventPlayerHurt（能拿到真实 dmg_health / hitgroup / weapon）
  ├─ 判断受害者是否是 NPC（按 targetname 或自定义标记）
  └─ 通过 ConVar / 命令把伤害值传给 VScript
        ↓
VScript npcDamage(agent, realDamage, "css")
```

限制：
- 需要玩家装 CounterStrikeSharp（本框架目前不依赖）
- CSS 和 VScript 之间没有可靠的双向通道（见 `CS-SCRIPT-API-NOTES.md`）
- 所以这是"可选增强"，不是 v1.0 的必需项

## 一句话

- **NPC → 玩家**：真实伤害，可以用。
- **玩家 → NPC**：简化伤害，能用，但别当成原生武器伤害。
