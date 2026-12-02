# Changelog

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
