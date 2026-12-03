# CS2 NPC Framework

**A lightweight, extensible NPC framework for CS2, built on the native JavaScript scripting system (`cs_script`).**

给两种人用：

| 你是 | 你能得到 |
|---|---|
| **开发者** | 一个能跑的 NPC 运行时（实体绑定 / tick / 生命周期 / 伤害 / 行为注册），写自己的 `behavior` 就能做出巡逻怪、守卫、Boss，不用碰 Core |
| **玩家 / 地图作者** | 用这个框架做的 mod；安装方式见 [`docs/INSTALL.md`](docs/INSTALL.md) |

框架只提供机制，不规定玩法。「发现即追、进入范围就打」只是一个默认行为，可以整个换掉。

MIT。

## 版本性质

**v1.5.1 是实验版（Experimental / Playable），不是稳定版。**

当前状态：

```text
v1.5.1
FEATURE COMPLETE
AUTOMATED VALIDATION PASSED

PLAYER ACCEPTANCE PENDING
RELEASE GATE 1 BLOCKED
WORKSHOP PUBLICATION HOLD
```

门 1 是三道真人验收，全部通过前工坊 item 保持下架。见
[`docs/WORKFLOW.md`](docs/WORKFLOW.md) 和 [`docs/PLAYER_ACCEPTANCE.md`](docs/PLAYER_ACCEPTANCE.md)。

| 已验证 | 未验证 |
|---|---|
| 模块独立构建与加载 | 真人击杀 NPC 的完整链路 |
| 三模块组合（arena） | 多人同时开 HUD 菜单 |
| 模块故障隔离（20 断言） | 客户端按键绑定（按 H） |
| HUD 显示 / 菜单 / 超时 | Weapon 伤害显示（需要玩家实际受伤） |
| 第三方示例（third-party-min） | 长期稳定性（10 回合加速回合） |

完整清单见 [`docs/EVIDENCE_INDEX.md`](docs/EVIDENCE_INDEX.md)。
每条结论都带证据、验证环境和覆盖范围 —— 没有证据的不写进「已验证」。

## ⚠️ 运行环境（先读这个）

| 环境 | 状态 |
|---|---|
| **CS2 Listen Server**（`cs2.exe -steam -insecure -worldwide`） | ✅ 已实机验证 |
| **CS2 Dedicated Server + `customgamemode`** | ❌ **VScript 完全不执行** |
| 官方地图（de_dust2） | ✅ |
| 自定义地图 | ⚠️ 未验证 |
| 需要 CounterStrikeSharp / Metamod | ❌ 不需要 |

**要长期托管的专用服务器，这个框架目前用不了。** 详见 [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md)。

## 能做什么 / 不能做什么（全部实测）

| 能力 | 状态 | 说明 |
|---|---|---|
| 预置实体 → 持续运行 NPC | ✅ | `prop_dynamic` + `point_script` |
| IDLE → CHASE → ATTACK | ✅ | 412 次移动 / 0 blocked |
| 真 tick | ✅ | `SetThink` + `GetGameTime`，1286 次无漂移 |
| NPC 打玩家（真实伤害） | ✅ | `TakeDamage`，护甲/出生保护都在 |
| 玩家打 NPC | ⚠️ | `OnBulletImpact` + 固定伤害，**不是**原生武器伤害（见 `docs/DAMAGE.md`） |
| 死亡 → 清理 → 回合复活 | ✅ | 4 回合 2317 移动、13 死亡清理、零残留 |
| 动画 | ⚠️ | 走实体输入 `SetAnimation*`，序列名要试 |
| 寻路 / 避障 | ❌ | 直线 + 航点 + 间距 |
| 运行时创建实体 | ❌ | `Entities.Spawn("npc_zombie")` → `bad classname` |
| 控制原版 BOT | ❌ | BOT 的 AI 在 C++ 层 |

## Verification Status

**Verified in-game** (CS2 1.42.0.1, listen server, de_dust2):

- NPC spawning, placement, per-slot configuration
- Chase / move / attack (`TakeDamage` with real armour and spawn protection)
- Death, cleanup, cross-round revival
- RoundStart / RoundEnd idempotency (called twice, no duplication)
- Entity registry and name-based relinking after handles go stale
- Scheduler-driven thinking (`SetThink` + `GetGameTime`)
- Cleanup leaves no residual entities

**Code-reviewed, not verified in-game**:

- `OnScriptReload` cleanup under `-tools` mode

**Not claimed**:

- Hot reload reliability across arbitrary reload scenarios
- Multi-addon compatibility
- Dedicated server support (VScript does not execute there)

## 结构

```text
src/                      多文件源码（维护用）
  core/state.js             状态常量 + 默认配置
  core/util.js              距离 / 日志 / BOT 判定
  core/registry.js          实体绑定、按需重绑、generation
  core/lifecycle.js         血量、死亡、清理、复活
  core/scheduler.js         唯一的 tick 所有者
  integration/bootstrap.js  实体查找（只做资源绑定）
  integration/behavior.js   行为注册表
  systems/targeting.js      目标选择
  systems/movement.js       航点移动 + 卡住检测
  systems/combat.js         攻击 + 受击
  systems/animation.js      动画输入
  systems/ai.js             agent 推进 + 默认 aggressive 行为
  debug/commands.js         cheat 命令
  entry.js                  装配 / 幂等 / 热重载
  weapon/state.js           武器模块：常量 + 统计
  weapon/registry.js        效果注册 + 优先级排序
  weapon/hooks.js           独占伤害钩子 + 效果链
  hud/state.js              HUD 模块：常量 + 布局表
  hud/registry.js           布局注册 + 实体解析
  hud/api.js                文本 / class / 点击
scripts/build.js          拼接 → dist/{npc,weapon,hud}_core.vjs
scripts/package.ps1       打包示例 addon → dist/basic_npc-v*.zip
dist/npc_core.vjs         NPC 产物（单文件，41KB）
dist/weapon_core.vjs      武器产物（9KB，零依赖）
dist/hud_core.vjs         HUD 产物（9KB，零依赖）
docs/                     架构、验证、API、模型、伤害、HUD、限制、行为、安装
examples/basic_npc/       最小可复现示例（一键构建）
examples/hello-npc/       你的第一个自定义 NPC（5 分钟）
examples/advanced-npc/    守卫 / 巡逻 / 猎手 三种行为组合
examples/basic-weapon/    武器模块示例（不加载 NPC）
examples/basic-hud/       HUD 模块示例（自定义面板）
```

`cs_script` 没有模块加载器，所以**发布产物必须是单文件**。源码拆分只为维护。

## 两条使用路径

**开发者**（想改框架）：

```bash
git clone <repo>
node scripts/build.js                    # 生成 dist/npc_core.vjs
powershell -File examples/basic_npc/build.ps1   # 生成可运行 addon
```

**玩家 / Workshop 作者**（只想用）：

下载 `basic_npc-v1.5.0.zip`，解压到 `<cs2>/content/csgo_addons/`，按 `docs/INSTALL.md` 启动。

打这个包：`powershell -File scripts/package.ps1` → `dist/basic_npc-v1.5.0.zip`。

## 试试看

**Steam Workshop（Friends Only）** — 当前有 5 张地图的演示 item：

| 地图 | item |
|---|---|
| de_dust2 | `3848979195` |
| de_mirage | `3849482808` |
| de_inferno | `3849482920` |
| cs_office | `3849482944` |
| cs_italy | `3849482966` |

从游戏内 Workshop 菜单选中就能进，不需要命令：`addoninfo.txt` 里的 `maps`
决定地图，`cfg/maps/<map>.cfg` 负责加载 NPC。

想自己做 NPC：继续往下读，从 `examples/hello-npc/` 开始。

## 分发状态

| 渠道 | 状态 | 说明 |
|---|---|---|
| GitHub | ✅ 已发布 | tag `v1.5.0` |
| Steam Workshop | ✅ 5 个 item | Friends Only，订阅即玩 |

**订阅即玩的关键**是 `cfg/maps/<map>.cfg`：引擎在关卡初始化时执行
`exec maps/<mapname>.cfg`，`spawn_group_load` 必须写在这个文件里，
不能只写在 `gamemode_custom_server.cfg`（那会导致双加载）。

## 安装

完整步骤见 [`docs/INSTALL.md`](docs/INSTALL.md)：从空 addon 到能跑的 NPC，含目录结构、cfg、vmap、打包、启动和排错表。

## 快速开始

### 1. 构建

```bash
node scripts/build.js
# ok      dist\npc_core.vjs
# files   12
# src     21976 bytes
# out     23479 bytes
```

构建脚本会检查产物里没有 `import`/`export`、没有 `Instance.GetTime()`。

### 2. 准备模型

人形模型在 `characters/models/<组>/<名>.vmdl`（`models/player/` 在 CS2 里不存在）。
模型必须打包进**你自己的 addon**：

```text
content/csgo_addons/<addon>/characters/models/<npc>/...
publish_rules.txt:   "include" "characters"
addon gameinfo.gi:   VpkDirectories "include" "characters"
```

详见 [`docs/MODELS.md`](docs/MODELS.md)。

### 3. 地图里放实体

```text
prop_dynamic  targetname = npc_slot_0
              model      = characters/models/<组>/<名>.vmdl
              solid      = 2          ← 必须是 2，solid 0 打不中

point_script  targetname = <addon>_controller
              cs_script  = scripts/vscripts/build/<short>.vjs
```

### 4. 接入脚本

```js
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

npcSetup({ slots: 4, speed: 110, attackDamage: 6 });

Instance.OnRoundStart(() => npcOnRoundStart());
Instance.OnRoundEnd(() => npcOnRoundEnd());
```

`npc_core.vjs` 的内容直接放在 `__RUNTIME__` 之后（构建期拼接）。

### 5. 启动

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <addon_id> nomapvalidation true +sv_lan 1
```

`-disable_workshop_command_filtering` 不能省，否则工坊 cfg 会被过滤。

## API

```js
npcSetup(config)          // 配置 + 初始化 + 启动调度
npcInstall()              // 只注册事件（幂等）
npcOnRoundStart()         // 摆放 + 重置（可重复调用）
npcOnRoundEnd()           // 全部杀死 + 清理
npcStatus()               // 统计字符串
npcKillAll(reason)
npcPlayAnim(agent, seq, loop)
```

配置项见 `src/core/state.js` 的 `NPC_DEFAULTS`。

**不同类型的 NPC**：每个 slot 可以单独覆盖数值，不用改核心代码。

```js
npcSetup({
    slots: 4,
    maxHealth: 100,      // 全局默认
    speed: 110,

    slotsConfig: {
        0: { maxHealth: 500, speed: 70, attackDamage: 20 },  // Boss
        1: { maxHealth: 60, speed: 150, attackRange: 60 },   // 快速杂兵
        // 2、3 用全局默认
    },
});
```

可覆盖的字段：`maxHealth` / `speed` / `sightRange` / `attackRange` / `attackDamage` / `attackCooldown`。

## 调试

`-condebug` 的日志经常不落盘。可靠办法：

```js
Console.ServerCommand("say [npc] " + msg);
```

cheat 命令（需要 `sv_cheats 1`）：

```text
npc_status    统计 + 每个 slot 的状态/血量/绑定代次
npc_kill      杀第一个存活 NPC
npc_relink    强制立即重绑所有实体
npc_reset     全部杀死并重新摆放
```

## 已知限制

见 [`docs/LIMITATIONS.md`](docs/LIMITATIONS.md)。最重要三条：

1. **Dedicated Server 不支持**（VScript 不执行）
2. **没有寻路**，复杂地形会卡
3. **玩家打 NPC 是简化伤害**，不是原生武器伤害

## License

**v1.5.1 起改为 PolyForm Noncommercial 1.0.0**（见 `LICENSE`）。

| 用途 | 是否允许 |
|---|---|
| 个人使用、学习、娱乐、实验 | ✅ |
| 非商业组织的内部使用（学校、慈善、政府） | ✅ |
| 免费发布你的 Mod / 地图 / 服务器 | ✅ |
| 修改、二次创作、再分发（保留协议和版权声明） | ✅ |
| **拿它赚钱**：卖 Mod、卖服务器、卖服务、付费订阅 | ❌ |
| 商业产品集成 | ❌ |

「商业用途需要单独授权」—— 想商用直接开 Issue 谈。

**v1.5.0 及更早的版本仍是 MIT**（已经分发出去的副本无法收回）。
新版本、新提交适用 PolyForm Noncommercial。

**打包进 addon 的模型/贴图/音效不在此协议范围**，Valve 资源和第三方资源
各有授权，公开分发前需逐个确认。
