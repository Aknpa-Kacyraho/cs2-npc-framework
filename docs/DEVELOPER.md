# 开发者指南

从零做一个使用 CS2 Mod Framework 的 Mod。不复制框架源码，只用构建产物。

如果你只想玩现成的 Mod，看 `INSTALL.md`。这份文档面向写代码的人。

## 1. 框架是什么

三个独立的运行时模块，每个都是一份单文件 VScript：

| 模块 | 产物 | 大小 | 提供 |
|---|---|---|---|
| NPC | `dist/npc_core.vjs` | 41KB | 实体绑定、tick、生命周期、行为注册 |
| Weapon | `dist/weapon_core.vjs` | 8.5KB | 伤害效果链、优先级、异常隔离 |
| HUD | `dist/hud_core.vjs` | 18KB | 自定义面板、文本、菜单 |

**它们互不依赖。** 只用 NPC 就只拼 `npc_core.vjs`，产物里不会出现 Weapon 或 HUD 的代码。
构建脚本会强制检查这一点，见 `MODULE_CONTRACT.md`。

玩家订阅的是**你的 Mod**，不是框架。运行时随你的 Mod 一起分发，
不要让玩家额外订阅一个前置 item。

## 2. 环境要求

| 项 | 要求 |
|---|---|
| CS2 | 正式版，`cs_script` 可用 |
| 运行方式 | **Listen server**（`-steam -insecure -worldwide`） |
| 专用服务器 | ❌ VScript 不执行，用不了 |
| Metamod / CounterStrikeSharp | 不需要 |
| 构建工具 | `resourcecompiler.exe`（CS2 自带） |
| 脚本语言 | JavaScript，无模块系统，必须拼成单文件 |

## 3. 获取产物

```powershell
git clone https://github.com/Aknpa-Kacyraho/cs2-npc-framework
cd cs2-npc-framework
node scripts/build.js
```

产出：

```text
dist/npc_core.vjs
dist/weapon_core.vjs
dist/hud_core.vjs
```

这些是**拼接用的源码片段**，不是可直接运行的脚本 —— 它们依赖宿主提供
`Instance` 和 `Console`（来自 `cs_script/point_script`）。

## 4. 项目结构

一个最小的 Mod 长这样：

```text
my-mod/
├── src/mod.vjs                 你的代码
├── cfg/maps/de_dust2.cfg       地图加载时执行
├── cfg/gamemode_custom_server.cfg
├── addoninfo.txt
├── gameinfo.gi
└── build.ps1                   拼 Core + 你的代码，编译
```

## 5. 构建 Core

`scripts/build.js` 把 `src/` 下的模块拼成单文件。你不需要改它。

```powershell
node scripts/build.js          # 三个都构建
node scripts/build.js npc      # 只构建 NPC
node scripts/build.js weapon
node scripts/build.js hud
```

构建时会检查：

- 产物里没有 `import` / `export`
- 产物里没有 `Instance.GetTime()`（不存在的 API）
- 没有引用其他模块的符号
- 语法能被解析

## 6. 你的第一个 Mod

### 6.1 写代码

`src/mod.vjs`：

```js
// NPC：注册一个行为，然后装配
npcRegisterBehavior("guard", (agent, ctx) => {
    const target = ctx.findNearestTarget(agent, 900);
    if (!target) { ctx.idle(agent); return; }

    if (ctx.distanceTo(agent, target) <= agent.stats.attackRange) {
        agent.state = "ATTACK";
        ctx.attack(agent, target);
    } else {
        ctx.chase(agent, target);
        ctx.moveTo(agent, target);
    }
});

npcSetup({
    slots: 2,
    slotsConfig: { 0: { behavior: "guard" } },
});

// 事件由你注册（见第 8 节）
Instance.OnRoundStart(() => npcOnRoundStart());
Instance.OnRoundEnd(() => npcOnRoundEnd());
```

### 6.2 拼进 addon

`build.ps1` 的核心只有三步：

```powershell
# 1. 拼：import + Core + 你的代码
$bundle = @"
import { Instance, Console } from "cs_script/point_script";
$([IO.File]::ReadAllText("dist/npc_core.vjs"))
$([IO.File]::ReadAllText("src/mod.vjs"))
"@

# 2. 编译成 .vjs_c
[IO.File]::WriteAllText("$tmp\mod.js", $bundle, (New-Object Text.UTF8Encoding($false)))
& $rc -i "$tmp\mod.js" -game "$Cs2\game\csgo" -novpk

# 3. 放进 addon
Copy-Item "$Cs2\game\csgo_addons\<build>\maps\scripts\mod.vjs_c" "addon\scripts\vscripts\build\"
```

完整可运行的版本见 `examples/basic_npc/build.ps1`。

### 6.3 地图里要有挂载点

NPC 需要地图里预置 `prop_dynamic` 实体，HUD 需要 `custom_hud_layout` 实体。
用 `examples/basic_npc/make_vmap.py` 或 `examples/combined-demo/make_vmap.py` 生成。

**脚本不能创建这些实体** —— `Entities.Spawn` 不能动态创建 `point_script`，
`prop_dynamic` 也需要预置。这是引擎边界。

## 7. 组合三个模块

```js
// 三个 Core 都在同一个文件里，直接调用
npcSetup({ slots: 4 });
weaponSetup({ enabled: true });
hudRegisterLayout("main", { entity: "my_hud", fields: { line1: "hud_line1" } });
```

**跨模块的业务逻辑写在你的 Mod 里**，不要在 Core 之间互调：

```js
// 对：Mod 层读 NPC 状态，写给 HUD
hudText("main", "line1", "survivors: " + npcCountAlive());

// 错：要求 HUD 模块知道 NPC 模块的存在
// hudBindNpc("main");   ← 框架不提供
```

完整示例见 `examples/combined-demo/`，它同时用三个模块，100KB。

## 8. 事件所有权

`cs_script` 的很多事件是**单回调**：注册第二个会覆盖第一个。

| 事件 | 谁注册 |
|---|---|
| `OnModifyPlayerDamage` | Weapon 模块（独占） |
| `OnCustomHudClicked` | HUD 模块（转发给所有回调） |
| `OnPlayerChat` | HUD 模块（`hudToggleOnChat`） |
| `OnRoundStart` / `OnRoundEnd` | **你的 Mod** |
| `OnPlayerDisconnect` | **你的 Mod** |
| `OnBulletImpact` | NPC 模块 |
| `SetThink` / `SetNextThink` | NPC 模块（它的调度器） |

`SetThink` 也是单回调。**不要自己调 `Instance.SetThink`** —— 会把 NPC 的调度器
覆盖掉，而且没有任何报错。需要帧循环时挂到 NPC 的 tick 上：

```js
npcOnTick(0.5, (now) => {
    // 每 0.5 秒跑一次，跟着 NPC 的调度走
});
```

`npcOnTick` 的约定：

| 项 | 行为 |
|---|---|
| 间隔 | 小于 `tickInterval` 时按 `tickInterval` 走 |
| 异常 | 单个回调抛错只记日志，不影响其他回调 |
| 返回值 | 取消函数，`const off = npcOnTick(...); off();` |
| 生命周期 | 跨回合保留，换图后脚本重载会清空 |

同时用多个模块时，让 HUD 不要自己管生命周期事件：

```js
hudInstall({ manageEvents: false });   // HUD 不注册 OnRoundEnd / OnPlayerDisconnect

Instance.OnRoundEnd(() => {
    npcOnRoundEnd();
    hudCloseAll("main");
});

Instance.OnPlayerDisconnect((event) => {
    hudClose("main", event.playerSlot);
});
```

**你的 Mod 初始化必须幂等**：重复调用 `npcSetup` / `weaponSetup` / `hudInstall`
不会重复注册，但如果你自己写初始化函数，要自己保证。

## 9. 配置

每个模块有自己的配置入口，不共享：

```js
npcSetup({ slots: 4, speed: 130, maxHealth: 150 });
weaponSetup({ enabled: true, debug: false });
hudSetup({ debug: true, openTimeout: 20 });
```

NPC 的完整配置项见 `API.md`。Weapon 和 HUD 的配置项在各自文档里。

## 10. 错误处理

框架的约定（`MODULE_CONTRACT.md`）：

| 场景 | 行为 |
|---|---|
| 注册非法参数 | 返回 `false`，打日志，不抛异常 |
| 回调抛异常 | 捕获、记日志、继续下一个 |
| 实体缺失 | 返回 `false`，警告一次，不刷屏 |
| API 版本不足 | `xxxRequireApi(n)` 返回 `false` |

**初始化失败不会静默**：NPC 找不到实体会打 `setup: missing:npc_slot_0`，
HUD 找不到布局实体会打 `layout entity not found: <name>`。

每个模块的日志有前缀：`[npc]` / `[weapon]` / `[hud]`。

## 11. 打包 addon

必需的四个文件：

```text
addon/
├── addoninfo.txt       maps = [ "de_dust2" ]
├── gameinfo.gi         VpkDirectories 要 include 用到的目录
├── cfg/gamemode_custom_server.cfg   只放通用设置
├── cfg/maps/<map>.cfg               spawn_group_load 放这里
└── scripts/vscripts/build/<name>.vjs_c
```

`gameinfo.gi` 的 `VpkDirectories` 决定什么进 VPK：

```text
"include" "cfg"
"include" "maps"
"include" "scripts"
"include" "panorama"     ← 用 HUD 必须加
"include" "characters"   ← 用自定义模型才需要
```

`cfg/maps/<map>.cfg`：

```text
sv_cheats 1
spawn_group_load my_bootstrap
```

**不要把 `spawn_group_load` 写进 `gamemode_custom_server.cfg`** ——
命令行启动会同时执行两个 cfg，会加载两遍。

## 12. 发布工坊

用 CS2 Workshop Manager（CLI 或 GUI）：

```powershell
CS2WorkshopManager-CLI.exe upload --addon my-mod --id <item> --visibility friendsonly
```

发布前检查：

- `publish_rules.txt` 要 include `panorama`（如果用了 HUD）
- 缩略图 512x512
- `addoninfo.txt` 的 `maps` 和实际地图一致

**一图一 item**：一个工坊 item 只能有一个默认地图，多地图靠命令行。

## 13. 排错

| 现象 | 原因 | 解决 |
|---|---|---|
| 脚本完全不执行 | 用的是 dedicated server | 换 listen server |
| cfg 不执行 | gameinfo 是 WithBots | 换 Online gameinfo |
| HUD 空白 | 布局没编译成 `.vxml_c` | 见 `HUD.md` |
| HUD 空白 | 地图没有 `custom_hud_layout` | 放实体 |
| HUD 空白 | 打包规则没放行 `panorama` | 改 gameinfo + publish_rules |
| NPC 不动 | 实体名不匹配 | 看 `[npc] setup:` 日志 |
| 伤害效果不触发 | 武器名不匹配 | `Console.Log(ctx.weaponName)` |
| 菜单打不开 | 聊天命令拼错 | 精确匹配，区分大小写 |
| 两个模块抢事件 | 单回调 | 见第 8 节 |

## 14. 下一步

- 模块契约：`MODULE_CONTRACT.md`
- NPC API：`API.md`、`BEHAVIOR.md`
- Weapon：`WEAPON.md`
- HUD：`HUD.md`
- 实机证据：`VERIFIED.md`
