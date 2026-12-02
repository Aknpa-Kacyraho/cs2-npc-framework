# CS2 NPC Framework

**A lightweight, extensible NPC framework for CS2, built on the native JavaScript scripting system (`cs_script`).**

给两种人用：

| 你是 | 你能得到 |
|---|---|
| **开发者** | 一个能跑的 NPC 运行时（实体绑定 / tick / 生命周期 / 伤害 / 行为注册），写自己的 `behavior` 就能做出巡逻怪、守卫、Boss，不用碰 Core |
| **玩家 / 地图作者** | 用这个框架做的 mod；安装方式见 [`docs/INSTALL.md`](docs/INSTALL.md) |

框架只提供机制，不规定玩法。「发现即追、进入范围就打」只是一个默认行为，可以整个换掉。

MIT。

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
scripts/build.js          拼接 → dist/npc_core.vjs
scripts/package.ps1       打包示例 addon → dist/basic_npc-v*.zip
dist/npc_core.vjs         发布产物（单文件）
docs/                     架构、验证、API、模型、伤害、限制、行为、安装
examples/basic_npc/       最小可复现示例（一键构建）`n  examples/hello-npc/       你的第一个自定义 NPC（5 分钟）`n  examples/advanced-npc/    守卫 / 巡逻 / 猎手 三种行为组合`n  examples/basic-weapon/   武器模块示例（不加载 NPC）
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

下载 `basic_npc-v1.0.0.zip`，解压到 `<cs2>/content/csgo_addons/`，按 `docs/INSTALL.md` 启动。

打这个包：`powershell -File scripts/package.ps1` → `dist/basic_npc-v1.0.0.zip`。

## 试试看

想在游戏里看到它跑起来：

**Steam Workshop — [CS2 NPC Framework Demo](https://steamcommunity.com/sharedfiles/filedetails/?id=3848979195)**

工坊版本是**体验入口**，演示框架在真实环境里的效果。
它需要手动启动参数（见下方「分发状态」），不是订阅即玩。

想自己做 NPC：继续往下读，从 `examples/hello-npc/` 开始。

## 分发状态

| 渠道 | 状态 | 说明 |
|---|---|---|
| GitHub | ✅ 已发布 | `v1.0.0`，含 `npc_core.vjs` 与 `basic_npc-v1.0.0.zip` |
| Steam Workshop | ⚠️ Unlisted | item `3848979195`，**需要手动启动参数** |

**工坊版本不是订阅即玩。** 它是 overlay addon，必须这样启动：

```text
cs2.exe -steam -insecure -console -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode 3848979195 nomapvalidation true +sv_lan 1
```

从游戏内 Workshop 地图浏览器直接选中它能否自动挂载，**尚未验证**
（需要真实客户端 UI 操作，无法在没有人工点击的情况下确认）。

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

框架代码 MIT（见 `LICENSE`）。

**打包进 addon 的模型/贴图/音效不在 MIT 范围内**，Valve 资源和第三方资源各有授权，公开分发前需逐个确认。
