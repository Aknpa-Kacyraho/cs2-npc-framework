# Changelog

## v1.4.0

兼容性验证版本。没有移动算法改动，API 版本仍是 1。

### 新增

- `persistentStuck` 指标：同一 NPC 连续 3 次 stuck 且位移 < 32
- `MOVE_SUMMARY` 增加 `persistent=` 字段

### 验证

地图从 3 张扩到 **5 张**，新增两张人质图：

| 地图 | stuck | recovered | persistent | blockedMoves |
|---|---|---|---|---|
| `cs_office` | 16 | 14（88%） | 0 | 1 |
| `cs_italy` | 38 | 33（87%） | 0 | 16 |

加上之前的 6 回合复测（`stuck=69 recovered=68 persistent=1`），
移动系统达到阶段性结案标准：

- 不引入 `TraceLine` 局部避障
- 不调整 `minSpacing`
- 保留 `persistentStuck` 观测

重新评估的触发条件写进了 `docs/VERIFIED.md`。

### 已知问题

- `cs_italy` 的 `blockedMoves=16` 明显高于其它图（窄空间里间距约束开始起作用），
  但没有变成 `persistentStuck`
- 唯一的 `persistentStuck` 出现在 6 回合复测的最后一回合，保留为已知现象

## v1.3.1
## v1.3.1

统计修复 + 移动可观测性。API 版本不变（仍是 1）。

### 修复

- `selected` 每 tick 都在累加：攻击时状态被设为 `ATTACK`，下一拍切回 `CHASE` 又被算成新交战。
  现在每回合每个 agent 只记一次（实测 `sel=204` → `sel=4`）。

### 新增

- 回合结束输出 `MOVE_SUMMARY`：`stuck` / `recovered` / `near` / `mid` / `far` / `blockedMoves`
- `stuck` 按与目标的距离分档（≤200 / ≤800 / >800）
- `recovered` 统计卡住后又成功移动的次数
- `blockedMoves` 与 `stuck` 分开统计
- `docs/TEST-PLAN.md` 增加「移动数据采集」：静止目标测不出 stuck，要用 `targetBots: true` 追 BOT

### 数据

单回合（4 NPC 追 10 BOT，约 100 秒）：

```text
MOVE_SUMMARY stuck=33 recovered=29 near=12 mid=16 far=5 blockedMoves=0
```

88% 的卡住能自行恢复，`toGoal` 全在航点上限内，`blockedMoves=0`。
结论：暂不引入 TraceLine 避障，也不调 `minSpacing`。

## v1.3.0
## v1.3.0

开发者接入与生态准备。这一版几乎没有新功能，全部围绕「陌生人能不能用起来」。

### 新增

- `npcGetVersion()` / `npcGetApiVersion()` / `npcRequireApi(min)` — 框架版本与 API 版本分离
- 构建产物 header 自动带版本，从 `src/core/state.js` 读取，不会漂移
- `docs/TROUBLESHOOTING.md` — 12 类现象 → 检查顺序 → 常见原因
- `docs/MAP-COMPATIBILITY.md` — 把「加载 / 创建 / 索敌移动 / 攻击」四层分开记录
- `CONTRIBUTING.md` — 层边界、不该做的事、本地开发流程
- `.github/ISSUE_TEMPLATE/` — bug 与 feature 模板，bug 模板只要求必要诊断信息
- README 增加 Workshop 体验入口链接

### 验证

第三张官方地图 `de_inferno` 通过（加载 / 创建 4/4 / 索敌 / 移动 / 攻击 `dmg 6`）。
现在三张图（dust2 / mirage / inferno）用同一份 Core、同一份 Integration、同一个 bootstrap vmap。

### 明确不声称

- 不支持 Dedicated Server（VScript 不执行）
- 不支持 Workshop 菜单自动挂载（未验证，需要手动启动参数）
- 不支持「所有官方地图」——只验证了三张

## v1.1.0
## v1.1.0

Integration 与扩展能力。核心目标从「能运行 NPC」变成「别人能基于它写自己的 NPC」。

### 新增

- `npcBootstrap({ prefix, count, names })` — 只做实体查找，返回 `{ slots, valid, errors }`，失败不抛异常
- `npcRegisterBehavior(name, think)` — 第三方注册行为，同名覆盖
- `npcGetBehavior` / `npcListBehaviors`
- per-slot 配置：`slotsConfig: { 0: { maxHealth, speed, attackDamage, behavior, ... } }`
- `ctx` 行为上下文：`findNearestTarget` / `distanceTo` / `moveTo` / `moveToPoint` / `retreatFrom` / `attack` / `chase` / `idle` / `log`
- `docs/API.md` — 全部公开接口、配置默认值、错误处理、版本兼容
- `docs/BEHAVIOR.md` — 行为开发指南，含 guard / patrol / coward 三个可抄示例
- `docs/INSTALL.md` — 从空 addon 到能跑的 NPC，12 节
- `examples/hello-npc/` — 5 分钟做出第一个自定义 NPC 的完整示例
- 移动诊断：`stuck` 日志带 `toTarget` / `toGoal` / `blocked`
- 未知 behavior 名回落 `aggressive` 并打一次日志（之前静默回落）

### 变更

- 源码拆成 14 个模块（`core/` + `integration/` + `systems/` + `debug/`），构建时拼成单文件
- Entity Registry 与实例分离：`binding`（BOUND/LOST）+ `generation`（重绑代次）
- 重绑改为按需 + 2 秒重试间隔
- Scheduler 成为唯一的 tick 所有者

### 验证

- de_mirage 跨地图（同一份 Core / 同一份 Integration / 同一个 vmap）
- 自定义行为隔离：`pacifist` 行为只作用于 slot 2，其余三个正常攻击
- 幂等性：连调两次 RoundStart / RoundEnd，实体数量和统计都不翻倍
- `npcBootstrap` 正反路径（正常 4 个 / 显式错误名返回 errors）

## v1.0.0
## v1.0.0

首个可用版本：在**官方 CS2 地图**上用 `cs_script` 跑自定义 NPC。

### 能力

- 预置 `prop_dynamic` → 持续运行的 NPC（IDLE / CHASE / ATTACK / DEAD / CLEANUP）
- `SetThink` + `GetGameTime` 驱动，0.25 秒一拍
- 直线 + 航点移动，带最小间距和卡住冷却
- NPC 打玩家走 `TakeDamage`（真实结算）
- 玩家打 NPC 走 `OnBulletImpact`（简化伤害，见 `docs/DAMAGE.md`）
- 死亡 → 移出世界 → 回合复活，句柄失效自动重绑
- per-slot 配置：同一张图里放不同强度的 NPC
- 动画走实体输入 `SetAnimation*`（序列名要试）

### 工程

- 12 个源文件 → `scripts/build.js` 拼接成单文件 `dist/npc_core.vjs`
- 构建时检查：无 `import`/`export`、无 `Instance.GetTime()`、关键函数存在
- GitHub Actions：构建 + 静态检查 + 上传产物
- 示例 vmap 已验证可被 `resourcecompiler` 编译

### 文档

- `docs/VERIFIED.md` — 全部实机结论和日志证据
- `docs/CS-SCRIPT-API-NOTES.md` — cs_script 实测 API 笔记
- `docs/MODELS.md` — 可用人形模型路径与打包步骤
- `docs/DAMAGE.md` — 伤害语义
- `docs/LIMITATIONS.md` — 环境要求与能力边界
- `docs/ARCHITECTURE.md` — 三层结构与启动链路
- `docs/TEST-PLAN.md` — 验收清单与危险写法

### 已知限制

- **只支持 Listen Server**：Dedicated + `customgamemode` 下 VScript 不执行
- 没有寻路，复杂地形会卡
- 玩家打 NPC 是固定伤害，不是原生武器伤害
- 动画需要正确的序列名，CS2 的 `vmdl_c` 里是哈希存储
- 实体不能运行时创建，必须预置在 vmap

### 未验证

- tools 模式热重载（`OnScriptReload`）：代码有保护，未实机
- 自定义地图
- 超过 4 个 NPC 的并发
