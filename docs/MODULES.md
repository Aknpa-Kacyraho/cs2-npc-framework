# 模块边界

目标产品名：**CS2 Mod Framework**（当前仓库仍叫 `cs2-npc-framework`，见 `ROADMAP.md`）。

## 三个层次

```text
Framework        运行时与 API，开发者用
   ↓
Module           Framework 的功能单元（NPC、Weapon…）
   ↓
Mod              最终产物，玩家订阅
```

| 层 | 谁用 | 例子 |
|---|---|---|
| Framework | 开发者 | `npcSetup` / `weaponRegisterEffect` / 配置 / 日志 / 错误处理 |
| Module | 开发者 | NPC 行为注册、武器效果注册 |
| Mod | 玩家 | 工坊 item，一个具体玩法 |

**玩家订阅的是 Mod，不是 Framework。** 运行时随 Mod 一起分发，不要让人额外订阅一个前置 item。

## 模块划分

### NPC Module（已实现，v1.4.1）

| 提供 | 说明 |
|---|---|
| 实体绑定 | `npcBootstrap` / `npcSetup`，从世界找 `prop_dynamic` |
| 行为注册 | `npcRegisterBehavior(name, fn)` |
| 工具上下文 | `ctx`：索敌、移动、攻击、撤退、动画 |
| 生命周期 | IDLE / CHASE / ATTACK / DEAD / CLEANUP，回合幂等 |
| 配置 | per-slot 覆盖 + 运行时 `npc_config` |

**不做**：寻路（无 navmesh）、自定义模型格式、玩家状态控制（要 CSS）。

### Weapon Module（已实现，实验阶段，尚未发布）

| 模块 | 状态 |
|---|---|
| NPC | 已发布 v1.4.1 |
| Weapon | 已实现，实验阶段，尚未发布（API v1） |

**定位**：现有武器的玩法扩展，不是自定义武器。
效果链、优先级、异常隔离已在实机验证，详见 [`WEAPON.md`](WEAPON.md)。

| 能做 | 不能做 |
|---|---|
| 改伤害结算（`OnModifyPlayerDamage`） | 改武器属性（`CSWeaponData` 只读） |
| 按武器/部位/状态触发效果 | 创建新武器类型（无 SWEP） |
| 开火、换弹、拾取事件钩子 | 改模型/皮肤（那是 WeaponPaints 的领域） |
| 弹药管理（`SetClipAmmo`） | 改变射速、后坐力 |

**第一版范围**：伤害计算扩展 + 最基础的效果组合。

**对外说法**必须是「武器玩法扩展」，不能是「自定义武器框架」。

## 共享什么，不共享什么

| 能力 | NPC | Weapon | 是否抽公共层 |
|---|---|---|---|
| 注册机制 | behavior | effect | **暂不**（等第二种需求出现） |
| 配置 | `npc_config` | `weapon_config` | 暂不 |
| 生命周期 | agent | effect | 暂不 |
| 事件分发 | 自有 | 自有 | 暂不 |
| 日志 | `[npc]` | `[weapon]` | 可以共用格式 |
| 错误处理 | try/catch + 日志 | 同 | 可以共用 |

**不要为了复用而提前抽象。** NPC 是唯一经过实机验证的模块，
此时提取 `registerModule/registerBehavior/registerEffect` 这种通用注册系统属于过度设计。

等 Weapon 模块真的出现第二种注册需求，再提取两者**真实共有**的部分。

## 模块之间

- NPC 和 Weapon **没有代码依赖**
- 但可以协作：武器效果影响 NPC 伤害，NPC 攻击触发武器事件
- 协作通过事件，不通过互相 import

## 什么不属于 Framework

| 内容 | 归属 |
|---|---|
| 武器外观 / 皮肤 / 涂装 | WeaponPaints 之类的独立工具 |
| 地图 | 各自的地图 addon |
| 模型资源 | 使用者自己准备，注意授权 |
| 特定玩法（僵尸、Boss 战） | Mod 层，不是 Framework |

判断标准：**「换一个 Mod 还需要它吗？」** 需要 → Framework；不需要 → Mod。
