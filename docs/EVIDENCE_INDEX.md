# 证据索引

每个对外结论对应的证据、验证环境和覆盖范围。

**不要只看结论。** `VERIFIED` 只覆盖 Scope 里写的范围，Limitation 里写的是没覆盖的部分。

## Gate 1：真人验收（阻塞中）

重新上架的硬性条件。**不通过就不上架。**

| Evidence | 项目 | 状态 |
|---|---|---|
| EV-29 | CD-03-B 真人击杀（伤害 → 死亡 → 计数） | PENDING |
| EV-15 | Weapon+HUD 伤害显示 | PENDING |
| EV-22 | MP-01~05 多人菜单 | PENDING |

**已通过的基础验证**（EV-01～EV-28）不代表门 1 通过 ——
它们只证明机制、构建和单人场景，不证明真实玩家能用。

## 状态定义

| 状态 | 含义 |
|---|---|
| `VERIFIED` | 实际跑过，有日志/断言/截图 |
| `PARTIAL` | 主链路通过，但存在未覆盖的分支 |
| `UNVERIFIED` | 没有实际验证，只是设计或推断 |

构建通过、打包成功、文档写了，都不等于 `VERIFIED`。

## 验证等级

状态回答「有没有验证」，等级回答「验到哪一层」：

| 等级 | 含义 | 证据形式 |
|---|---|---|
| L0 | 静态检查通过 | 文件存在、引用对得上、构建成功 |
| L1 | 机制验证通过 | Mock、自动化断言 |
| L2 | 单人实机验证 | 实际进游戏操作 |
| L3 | 多人实机验证 | 双客户端或多人服务器 |
| L4 | 稳定性验证 | 多轮、长时间运行 |

**高等级不能自动推导低等级，低等级也不能冒充高等级。**
`L1` 全绿不代表 `L2`；`L2` 通过一次不代表 `L4`。

例如 HUD 这轮的教训：

- HUD 绘制机制：`L2`（basic-hud 实机显示）
- 存活人数随击杀变化：一开始只有 `L1`（代码），玩家反馈后才补到 `L2`
- 多人同时使用：`L0`（有设计），没有 `L3`

---

## 模块独立性

| ID | 结论 | 证据 | 环境 | 状态 | 限制 |
|---|---|---|---|---|---|
| EV-01 | 三个 Core 互不引用 | 构建期检查：产物里不能出现对方符号 | `node scripts/build.js` | VERIFIED | 只检查符号名，不检查行为耦合 |
| EV-02 | 示例的 vmap 引用和产物一致 | `scripts/check-examples.ps1`，5 个示例全过 | 构建产物 | VERIFIED | 不检查运行时是否真的加载 |

## NPC

| ID | 结论 | 证据 | 环境 | 状态 | 限制 |
|---|---|---|---|---|---|
| EV-03 | 实体绑定 | `[npc] agents 4/4` | de_dust2 listen server | VERIFIED | 只验证 4 槽位，未测更多 |
| EV-04 | 移动与卡住恢复 | 6 回合 `stuck=69 recovered=68` | de_dust2，NPC 追 BOT | VERIFIED | 局部绕行，无导航网格 |
| EV-05 | 碰撞与贴地 | 单回合 `stuck=5 recovered=4`，NPC 在通道内贴地 | de_dust2 | VERIFIED | U 型墙可能卡死；>24 台阶上不去 |
| EV-06 | 死亡 → 状态 → 清理 | `[npc] death slot 0 (command)` → `cleanup` | RCON 驱动 | VERIFIED | 只验证了 cheat 命令杀，未验证伤害致死 |
| EV-07 | 存活数查询 | `survivors 4→3→2→1→0` | arena + RCON | VERIFIED | 单回合内 |
| EV-08 | 回合生命周期 | 三回合 `round start` / `round end` 无重复 | arena | VERIFIED | 3 回合，不是长期稳定性 |

## Weapon

| ID | 结论 | 证据 | 环境 | 状态 | 限制 |
|---|---|---|---|---|---|
| EV-09 | 伤害可以修改 | `[weapon] dmg weapon_ak47 33.84 -> 67.68` | arena | VERIFIED | 只测真实玩家子弹 |
| EV-10 | 效果链优先级 | `×2`(100) 先于 `+5`(50) → `×2+5` | 契约测试 | VERIFIED | — |
| EV-11 | 事件期间注册快照 | 第一次不执行新效果，第二次执行 | 契约测试 | VERIFIED | — |
| EV-12 | 非法返回值只拒绝当前修改 | 4 个错误效果，`errors=4`，伤害不变 | 契约测试 | VERIFIED | — |
| EV-13 | `damageFlags` / `abort` | 不支持，会被忽略并记日志 | 代码 | VERIFIED | 未实现 |
| EV-14 | NPC 的 `TakeDamage` 伤害 | `inflictor=worldent weapon=none`，模块放过 | 日志 | VERIFIED | 不改 NPC 伤害 |
| EV-15 | 环境伤害 / 玩家对玩家 | — | — | UNVERIFIED | 没测过 |

## HUD

| ID | 结论 | 证据 | 环境 | 状态 | 限制 |
|---|---|---|---|---|---|
| EV-16 | 布局显示 | `players: 5` / `t=83s` 持续刷新 | basic-hud | VERIFIED | 固定坐标，未适配分辨率 |
| EV-17 | 文本更新 | `SetDialogVariableString` 生效 | basic-hud | VERIFIED | Label 必须自带 id |
| EV-18 | 聊天命令打开菜单 | `say !arena` → `[hud] open arena slot 0` | arena | VERIFIED | 聊天栏会显示命令 |
| EV-19 | 点击关闭 | `click slot=0 button=btn_b` → `close` | basic-hud | VERIFIED | 单客户端 |
| EV-20 | 超时关闭 | `open 15s` → `close` | arena | VERIFIED | — |
| EV-21 | 回合结束释放 | `round end, capture released` | arena | VERIFIED | — |
| EV-22 | 多人同时开菜单 | — | — | UNVERIFIED | 已知限制：全局 class 会互相影响 |
| EV-23 | 客户端绑键（按 H） | 本机 listen server 上 `ClientCommand` 无效果 | — | UNVERIFIED | 远程客户端没有证据 |

## 组合与第三方

| ID | 结论 | 证据 | 环境 | 状态 | 限制 |
|---|---|---|---|---|---|
| EV-24 | 三模块同时加载 | `[arena] ready — api npc=1 weapon=1 hud=1` | arena | VERIFIED | — |
| EV-25 | 跨模块协调只在 Mod 层 | `hudInstall({ manageEvents: false })` + Mod 转发 | 代码 | VERIFIED | 靠约定，不是强制 |
| EV-26 | 模块故障隔离 | 20 断言：NPC 失败不影响 Weapon/HUD | 故障注入测试 | VERIFIED | 只测初始化失败 |
| EV-27 | 第三方独立构建 | third-party-min，88KB，只用公开 API | 实机 | VERIFIED | 作者已知内部实现，隔离是形式上的 |
| EV-28 | 订阅即玩 | 5 个 NPC item，`execing maps/de_dust2.cfg` → `agents 4/4` | 工坊 item | VERIFIED | 需要 Online gameinfo |
| EV-29 | 真人击杀 NPC 完整链路 | — | — | UNVERIFIED | CD-03-B，伤害→死亡没连起来验过 |
| EV-30 | 长期稳定性 | 10 回合，钩子 total 固定，dead=40 clean=40 | arena + L4 脚本 | VERIFIED | 回合时间被加速到 15 秒，不是真实时长 |

---

## 按状态汇总

| 状态 | 数量 |
|---|---|
| VERIFIED | 25 |
| UNVERIFIED | 5 |

**UNVERIFIED 的五项**：

1. EV-15 环境伤害 / 玩家对玩家
2. EV-22 多人同时开菜单
3. EV-23 客户端绑键（按 H）
4. EV-29 真人击杀完整链路
5. （EV-01 的行为耦合部分）

## 怎么用这份索引

- 写发布说明时：只引用 `VERIFIED` 的条目
- 第三方接入时：先看对应模块的 `Limitation`
- 发现新问题时：先确认它属于哪个 `ID`，再决定是补证据还是改文档
- 不要在这里写「预计」「应该」—— 只写跑过的东西
