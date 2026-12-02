# 路线图

当前产品名是 `cs2-npc-framework`，目标产品名是 **CS2 Mod Framework**。
改名不是现在做，也不是必须做 —— 先把第一个模块交付出去。

## 阶段一：NPC v1.x 收尾（当前）

| 项 | 状态 |
|---|---|
| 五张地图验证 | ✅ |
| 移动阶段性结案（98.5% 恢复率） | ✅ |
| 配置校验 / 运行时配置 | ✅ |
| 开发者教程 `GETTING-STARTED.md` | ✅ |
| 五个工坊 item（一图一 item） | ✅ Friends Only |
| **冷启动验收** | ❌ **需要真人点一次 UI** |
| 转 Public | 等上一项 |

**完成标准**：一个干净环境的人订阅 → 菜单选中 → 进入地图 → 看到 4 个 NPC → 重启再来一次。
不需要录像，但需要一次真实操作。

## 阶段二：产品定位升级（不改代码）

| 任务 | 产出 |
|---|---|
| 确定统一产品名 | `CS2 Mod Framework` |
| 设计目录结构 | `src/npc/` + `src/weapon/` + 共用层 |
| 保留 NPC API 兼容 | `npcSetup` / `npcRegisterBehavior` 不改名 |
| 迁移文档与仓库名 | GitHub 改名（旧链接自动跳转，但文档要逐个改） |
| 模块开发规范 | 什么样代码属于 Framework，什么属于 Mod |

**门禁**：阶段一必须完成。否则会出现「两个都做一半」的状态。

## 阶段三：Weapon 技术验证（WEAPON-001）

**状态：三个问题都有答案，其中两个是限制。**

在写任何武器功能之前必须回答的问题，都已经实测（见 `VERIFIED.md` 第 25 节）：

| 问题 | 答案 |
|---|---|
| `event.inflictor` 能否识别武器？ | **真实子弹可以**。`inflictor` 是开枪的玩家，`event.weapon.GetData().GetName()` 拿到 `weapon_hkp2000` 这类名字 |
| `OnModifyPlayerDamage` 覆盖哪些伤害路径？ | **只覆盖真实子弹**。NPC 的 `TakeDamage` 是 `inflictor=worldent`、`weapon=none`、`hitGroup=-1` |
| 多个效果能否安全组合？ | **不能靠多个回调**。注册两个 `OnModifyPlayerDamage` 只有第一个会触发 |

### 这三条对架构的硬约束

**1. 效果链必须自己管**

不能写成：

```js
weaponRegisterEffect("a", ...);   // 内部注册一个 OnModifyPlayerDamage
weaponRegisterEffect("b", ...);   // 内部再注册一个 —— 永远不触发
```

必须做成「框架独占一个伤害钩子，内部按优先级跑所有效果」：

```text
游戏伤害事件
    ↓
一个钩子（框架独占）
    ↓
效果 A（priority 100）→ 效果 B（priority 50）→ 效果 C
    ↓
合并结果 → 返回
```

**2. 要明确每个效果看到的是哪一版伤害**

第一个效果看到的是衰减后的原始伤害（33.36），后面的看到的是前一步的结果。
API 必须写清楚这一点，否则效果组合的结果不可预测。

**3. NPC 伤害不带武器信息**

「NPC 用武器效果」需要给 `TakeDamage` 传 `inflictor`，但那会改击杀归属，
属于单独的技术验证，不在 v1.5 范围。

### 还没验的

- 返回 `damageFlags` 会不会覆盖其他系统改的标志
- 玩家对玩家、环境伤害（摔落）是否走同一条路径
- `abort: true` 对其他伤害处理逻辑的影响

**这三个没验完之前，不承诺完整的伤害效果系统。**

## 阶段四：Weapon Module v1.0

最小形态：

```js
weaponRegisterEffect("double_damage", {
    priority: 100,
    match(event, ctx) { return ctx.weaponName(event) === "ak47"; },
    apply(event, ctx) { return { damage: event.damage * 2 }; },
});
```

要求：
- 效果有优先级，框架按顺序执行
- 每个效果拿到的输入明确（原始伤害还是上一步结果）
- 不直接暴露原始事件结构

## 阶段五：生态

- NPC 与 Weapon 协作
- 通用事件系统
- 更多玩法模块
- 第三方示例项目

**不给这一阶段排日期**，以技术验证通过为前提。

## 明确不做

| 不做 | 原因 |
|---|---|
| 自定义武器实体 | CS2 没有 SWEP |
| 武器外观/皮肤 | 已有工具在做，属于另一个领域 |
| 通用插件系统 / 模块加载器 | 只有一个模块验证过，抽象会过度 |
| 寻路 / navmesh | 引擎没有暴露 |
| 玩家状态控制（冻结、换模） | 需要 CounterStrikeSharp，会破坏「零插件前置」定位 |

## 判断标准

任何时候拿不准某个功能该不该进 Framework，问：

1. **换一个 Mod 还需要它吗？** 不需要 → Mod 层
2. **只有一种模块用得上吗？** 是 → 先留在模块内，别抽公共层
3. **能不能用现有事件 + 一个小函数实现？** 能 → 不要新增 API 面
