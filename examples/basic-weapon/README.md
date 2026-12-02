# Basic Weapon — 武器模块示例

三个效果，全部用公开 API。**不加载 NPC 模块**，用来证明武器模块可以独立使用。

| 效果 | priority | 做什么 |
|---|---|---|
| `crit` | 200 | 每发子弹 ×1.8（`CRIT_CHANCE = 1` 时必定触发，便于验收） |
| `ak_double` | 100 | AK47 伤害 ×2 |
| `low_hp_guard` | 50 | 玩家血量低于 30 时受伤 ×0.5 |

## 构建

```powershell
powershell -File examples/basic-weapon/build.ps1
```

产出 `examples/basic-weapon/addon/`（23KB，只含武器模块）：

```text
addon/
├── addoninfo.txt
├── gameinfo.gi
├── cfg/gamemode_custom_server.cfg
├── cfg/maps/de_dust2.cfg
├── maps/weapon_bootstrap.vpk        12 KB
└── scripts/vscripts/build/weapondemo.vjs_c   10 KB
```

## 运行

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode weapondemo nomapvalidation true +sv_lan 1
```

## 期望日志

```text
[weapon] effect registered: crit (priority 200)
[weapon] effect registered: ak_double (priority 100)
[weapon] effect registered: low_hp_guard (priority 50)
[weapon] installed (api 1)
[demo] weapon module ready, effects: crit,ak_double,low_hp_guard

[demo] CRIT on weapon_hkp2000
[weapon] dmg weapon_hkp2000 39.24 -> 70.64     ← 39.24 × 1.8

[demo] CRIT on weapon_hkp2000
[weapon] dmg weapon_hkp2000 31.98 -> 28.78     ← × 1.8 × 0.5（暴击 + 低血保护）

[weapon] dmg weapon_sg556 29.03 -> 29.03       ← 没命中任何效果
```

**关键：日志里不应该出现任何 `[npc]` 开头的内容。** 出现了说明误加载了 NPC 模块。

## 验收清单

| 项 | 预期 |
|---|---|
| 独立构建 | `weapon_core.vjs` 可以被单独引用 |
| 独立运行 | 日志里没有 `[npc]` |
| 双倍伤害 | AK47 伤害是原始值 × 1.8 × 2 |
| 低血保护 | 血量 < 30 时结果再 × 0.5 |
| 暴击可复现 | `CRIT_CHANCE = 1` 时每发都暴击 |
| 效果组合 | 优先级 200 → 100 → 50 |
| 异常隔离 | 一个效果抛异常，其他照常 |
| 普通武器 | 不匹配时伤害不变 |

## 自己改

```js
// 只对某个武器
match: (event, ctx) => ctx.isWeapon("weapon_awp")

// 按命中部位（1=头 2=胸 3=腹 4=腿 …）
match: (event, ctx) => ctx.hitGroup === 1

// 按血量
match: (event, ctx) => ctx.player.GetHealth() < 50

// 读取原始伤害和流水伤害
apply: (event, ctx) => ({ damage: ctx.originalDamage * 3 })   // 忽略前面效果，按原始值算
```

**注意** `ctx.damage` 是流水值，`ctx.originalDamage` 是只读的原始值。
用哪个取决于你希望效果是否叠加。

详见 [`docs/WEAPON.md`](../../docs/WEAPON.md)。
