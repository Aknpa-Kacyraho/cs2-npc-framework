# 模块边界

目标产品名：**CS2 Mod Framework**（当前仓库仍叫 `cs2-npc-framework`，见 `ROADMAP.md`）。

## 状态

| 模块 | 状态 | API |
|---|---|---|
| NPC | 已发布 v1.5.0 | v1 |
| Weapon | 已实现，实验阶段，未发布 | v1 |
| HUD | 已实现，实验阶段，未发布 | v1 |

## 三个层次

```text
Framework        运行时与 API，开发者用
   ↓
Module           Framework 的功能单元（NPC、Weapon、HUD…）
   ↓
Mod              最终产物，玩家订阅
```

| 层 | 谁用 | 例子 |
|---|---|---|
| Framework | 开发者 | `npcSetup` / `weaponRegisterEffect` / `hudText` / 配置 / 日志 / 错误处理 |
| Module | 开发者 | NPC 行为注册、武器效果注册、HUD 布局注册 |
| Mod | 玩家 | 工坊 item，一个具体玩法 |

**玩家订阅的是 Mod，不是 Framework。** 运行时随 Mod 一起分发，不要让人额外订阅一个前置 item。

## 模块划分

### NPC Module（已实现，v1.5.0）

| 提供 | 说明 |
|---|---|
| 实体绑定 | `npcBootstrap` / `npcSetup`，从世界找 `prop_dynamic` |
| 行为注册 | `npcRegisterBehavior(name, fn)` |
| 工具上下文 | `ctx`：索敌、移动、攻击、撤退、动画 |
| 生命周期 | IDLE / CHASE / ATTACK / DEAD / CLEANUP，回合幂等 |
| 配置 | per-slot 覆盖 + 运行时 `npc_config` |

**不做**：寻路（无 navmesh）、自定义模型格式、玩家状态控制（要 CSS）。

### Weapon Module（已实现，实验阶段，尚未发布）

**定位**：现有武器的玩法扩展，不是自定义武器。
效果链、优先级、异常隔离已在实机验证，详见 [`WEAPON.md`](WEAPON.md)。

| 能做 | 不能做 |
|---|---|
| 改伤害结算（`OnModifyPlayerDamage`） | 改武器属性（`CSWeaponData` 只读） |
| 按武器/部位/状态触发效果 | 创建新武器类型（无 SWEP） |
| 开火、换弹、拾取事件钩子 | 改模型/皮肤（那是 WeaponPaints 的领域） |
| 弹药管理（`SetClipAmmo`） | 改变射速、后坐力 |

**对外说法**必须是「武器玩法扩展」，不能是「自定义武器框架」。

### HUD Module（已实现，实验阶段，尚未发布）

**定位**：屏幕自定义面板，给 Mod 显示状态或做简单菜单。
详见 [`HUD.md`](HUD.md)。

| 能做 | 不能做 |
|---|---|
| Panel / Label / Image / Button 自定义面板 | 改原生 HUD（血量、金钱、雷达） |
| 服务器驱动文本、class 切换 | 客户端脚本、事件绑定 |
| 聊天命令打开菜单 + 点击关闭 | flexbox / 自由布局 / 动画 |
| 超时 / 回合结束 / 断线自动释放输入 | 运行时改图片（未验证） |
| 和原生 UI 状态联动（`HUD_WINPANEL_VISIBLE` 等） | 按 H 直接打开（绑键未验证） |

**三个必要条件**：`.vxml` 源 + `custom_hud_layout` 实体 + 打包规则放行 panorama。
缺一个就只看到空白。

## 共享什么，不共享什么

| 能力 | NPC | Weapon | HUD | 是否抽公共层 |
|---|---|---|---|---|
| 注册机制 | behavior | effect | layout | **暂不**（等真实共性出现） |
| 配置 | `npc_config` | `weapon_config` | `hudSetup` | 暂不 |
| 生命周期 | agent | effect | layout | 暂不 |
| 事件分发 | 自有 | 自有 | 自有 | 暂不 |
| 日志 | `[npc]` | `[weapon]` | `[hud]` | 统一格式 |
| 错误处理 | try/catch + 日志 | 同 | 同 | 统一风格 |

**不要为了复用而提前抽象。** NPC 是唯一经过长时间实机验证的模块，
此时提取 `registerModule/registerBehavior/registerEffect` 这种通用注册系统属于过度设计。

三个模块真正共有的只有「日志前缀 + try/catch + 注册表」这几行，
抽出来的收益小于耦合成本。

## 模块之间

- NPC / Weapon / HUD **没有代码依赖**
- 但可以协作：武器效果影响 NPC 伤害，NPC 状态显示在 HUD 上
- 协作通过事件和公开 API，不通过互相 import

## 什么不属于 Framework

| 内容 | 归属 |
|---|---|
| 武器外观 / 皮肤 / 涂装 | WeaponPaints 之类的独立工具 |
| 地图 | 各自的地图 addon |
| 模型资源 | 使用者自己准备，注意授权 |
| 特定玩法（僵尸、Boss 战） | Mod 层，不是 Framework |

判断标准：**「换一个 Mod 还需要它吗？」** 需要 → Framework；不需要 → Mod。
