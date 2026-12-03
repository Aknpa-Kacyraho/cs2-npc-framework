# 路线图

## 当前状态

```text
v1.5.1
FEATURE COMPLETE
AUTOMATED VALIDATION PASSED

PLAYER ACCEPTANCE PENDING
RELEASE GATE 1 BLOCKED
WORKSHOP PUBLICATION HOLD
```

7 个工坊 item 已下架（Private），等门 1 通过后重新上架。

---

## 门 1：真人验收（阻塞中）

**这一关不过，什么都不重新上架。**

| 验收项 | 要求 | 原因 | 状态 |
|---|---|---|---|
| CD-03-B 真人击杀 | 必须通过 | 核心功能闭环（伤害 → 死亡 → 计数） | PENDING |
| Weapon+HUD 伤害显示 | 必须通过 | 核心组合功能（跨模块数据传递） | PENDING |
| MP-01~05 多人菜单 | 必须通过 | 面向普通玩家，多人场景不能豁免 | PENDING |

**MP-01~05 不是可选项**：目标是「普通玩家订阅使用」，
如果 HUD 菜单在多人环境有问题，单人测试全过也不能证明订阅体验合格。
可以延后执行，但不能在未完成时视为通过。

### 门 1 的状态定义

| 状态 | 含义 |
|---|---|
| `BLOCKED` | 存在未通过或未完成的必需验收 |
| `PASS` | 全部必需验收通过 |
| `FAIL` | 已执行且存在明确失败项 |

当前：`BLOCKED`。

### 验收之后

把结果写进 `docs/PLAYER_ACCEPTANCE.md`，同步更新 `docs/EVIDENCE_INDEX.md` 的
Gate 1 区块，然后才能进入门 2。

---

## 门 2：重新上架

**前置**：门 1 = PASS。

| 检查 | 内容 |
|---|---|
| 可见性 | 7 个 item 从 Private 改回 Friends Only |
| 许可证 | 描述里的 PolyForm Noncommercial 与 `LICENSE` 一致 |
| 版本 | 上传内容与 v1.5.x Release 产物一致 |
| 描述 | 标题、地图、协议、限制与实际内容一致 |
| 依赖 | 5 个 NPC item 的 addon 是 NPC+炸弹合体（64KB），不是纯炸弹 |
| 实测 | 至少重新订阅一次，确认能进 |

**重新上架命令**：

```powershell
powershell -File scripts\unpublish-framework-items.ps1   # 当前是下架
# 恢复时逐个：
& $exe edit --id <id> --visibility friendsonly
```

---

## 门 3：下一轮功能（未开始）

**不提前定方向**。

先收集门 1 的真人验收反馈，再根据实际问题决定：

- 如果 NPC 手感差 → 调移动/战斗数值，不动 API
- 如果 HUD 交互不够 → 再评估 UI 能力边界
- 如果多人菜单有问题 → 先修隔离，不加新功能
- 如果第三方接入有摩擦 → 补文档/示例，不扩 API

**在核心功能尚未完成验收时扩大维护范围，是上一轮已经踩过的坑。**

---

## 已完成（作为背景）

| 内容 | 证据 |
|---|---|
| NPC 碰撞与贴地 | `VERIFIED.md` 第 32 节 |
| `npcOnTick` 单回调修复 | 第 33 节 |
| CD-03-A 死亡→计数 | 第 33 节 |
| CD-06 菜单 / CD-10 三回合 | 第 34 节 |
| L4 十回合稳定性 | 第 35 节 |
| Weapon 契约 9 断言 | `tests/weapon_contract` |
| 模块故障隔离 20 断言 | `tests/module_faults` |
| 第三方构建（third-party-min） | `examples/third-party-min` |

---

## 明确不做

| 不做 | 原因 |
|---|---|
| 自定义武器实体 | CS2 没有 SWEP |
| 武器外观/皮肤 | 已有工具在做，属于另一个领域 |
| 通用插件系统 / 模块加载器 | 三个模块都还没通过真人验收，抽象会过度 |
| 寻路 / navmesh | 引擎没有暴露，局部绕行已够用 |
| 玩家状态控制（冻结、换模） | 需要 CounterStrikeSharp，会破坏「零插件前置」定位 |
| HUD 技能栏 / 商店 | `custom_hud_layout` 只支持 Panel/Label/Image/Button，做不了复杂交互 |

## 判断标准

任何时候拿不准某个功能该不该进 Framework，问：

1. **换一个 Mod 还需要它吗？** 不需要 → Mod 层
2. **只有一种模块用得上吗？** 是 → 先留在模块内，别抽公共层
3. **能不能用现有事件 + 一个小函数实现？** 能 → 不要新增 API 面
4. **有没有真人验收证据？** 没有 → 先补证据，别加功能
