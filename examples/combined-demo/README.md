# Framework Arena — 三模块组合示例

一个最小的「Mod」，同时使用 NPC / Weapon / HUD 三个模块。
**它不是第四个 Core**，只是一个普通项目：依赖三个产物，通过公开 API 实现全部玩法。

```text
NPC    4 个敌人：2 个巡逻型 + 2 个防守型
Weapon AK47 伤害 ×2
HUD    常驻状态条 + !arena 菜单
```

## 为什么放在这里

单模块示例只能证明「各自能用」。这个示例证明组合时仍然成立：

- 三个 Core 互不调用（构建期检查）
- 跨模块协调全部在 `src/mod.vjs`，也就是 Mod 层
- 同一套事件系统里没有抢注册（`hudInstall({ manageEvents: false })` 由 Mod 转发）
- 初始化失败有明确日志，不会静默半初始化

## 结构

```text
examples/combined-demo/
├── src/mod.vjs            Mod 层：行为、效果、HUD、事件、tick
├── panorama/.../arena_hud.vxml
├── panorama/.../arena_hud.css
├── maps/arena_bootstrap.vmap
├── make_vmap.py           生成地图（point_script + custom_hud_layout + 4 NPC）
├── build.ps1              拼三个 Core + Mod，编译脚本/布局/地图
└── run-test.ps1           本地实机验证（借 dynamic_bomb 工坊 item）
```

## 构建

```powershell
node scripts/build.js
powershell -File examples/combined-demo/build.ps1
```

产物约 100KB，其中脚本 78KB（41KB NPC + 8.5KB Weapon + 18KB HUD + Mod 层）。

## Mod 层做了什么

```js
// 行为
npcRegisterBehavior("patrol", ...);   // 4 点巡逻，发现玩家追击
npcRegisterBehavior("guard",  ...);   // 守点，700 内响应

// 模块装配
npcSetup({ slots: 4, slotsConfig: { 0: { behavior: "patrol" }, ... } });
weaponSetup({ enabled: true });
weaponRegisterEffect("ak_double", { match: c => c.isWeapon("weapon_ak47"), apply: c => ({ damage: c.damage * 2 }) });
hudRegisterLayout("arena", { ... });
hudToggleOnChat({ command: "!arena", layout: "arena", panel: "menu" });

// 事件只有一个回调，所以 HUD 不自己管
hudInstall({ manageEvents: false });

// Mod 统一转发
Instance.OnRoundStart(() => { npcOnRoundStart(); ... });
Instance.OnRoundEnd(() => { npcOnRoundEnd(); hudCloseAll("arena"); });
Instance.OnPlayerDisconnect((e) => hudClose("arena", e.playerSlot));

// 状态同步：轮询存活数，HUD 显示
function refreshStatus() {
    const alive = npcCountAlive();
    if (alive < arena.lastAlive) arena.kills += arena.lastAlive - alive;
    arena.lastAlive = alive;
    hudTexts("arena", { survivors: "survivors: " + alive, ... });
}
```

## 实机结果

```text
[npc] behavior registered: patrol
[npc] behavior registered: guard
[npc] agents 4/4
[weapon] effect registered: ak_double (priority 100)
[hud] layout attached: arena (arena_hud)
[hud] installed (api 1, events=external)
[arena] ready — api npc=1 weapon=1 hud=1

[hud] chat player=slot 0 text='[arena] type !arena to open the menu'
[weapon] dmg weapon_ak47 33.84 -> 67.68      ← 效果链
[npc] attack slot 0 dmg 3 hp 97               ← 四个 NPC 同时进攻
```

HUD 面板：

```text
FRAMEWORK ARENA
survivors: 4
kills: 0
state: fighting
```

## 验收状态

| ID | 项 | 状态 |
|---|---|---|
| CD-01 | 三个 Core 无相互符号依赖 | ✅ 构建期检查 |
| CD-02 | 两种行为都能运行 | ✅ `behavior registered: patrol/guard` |
| CD-03 | 击败一个，存活数减一 | ⚠️ 逻辑已实现（`npcCountAlive` 变化累加），未实机击杀验证 |
| CD-04 | AK 效果正确触发 | ✅ `33.84 -> 67.68` |
| CD-05 | HUD 数量与实际一致 | ✅ `survivors: 4` |
| CD-06 | 菜单打开、按钮可用 | ⚠️ 注册日志在，`!arena` 打开未单独实机点开 |
| CD-07 | 跨模块逻辑全在 Mod 层 | ✅ 代码结构 |
| CD-08 | 初始化失败有明确错误 | ⚠️ 未测 |
| CD-09 | 三个 Core 和 Mod 分别构建 | ✅ |
| CD-10 | 连续运行三轮 | ⚠️ 跑过多轮，未做专门的稳定性统计 |

「⚠️」不是失败，是还没拿到证据。不至于把没验的写成验过了。

## 已知问题

- **NPC 一回合内会杀死全部敌人**：4 个 NPC 同时攻击（3 伤害 / 3 秒），
  玩家 100 血撑不过 30 秒。示例参数已经调低，真实 Mod 需要自己平衡。
- **BOT 会干扰**：默认 BOT 会参战并触发回合结束。测试时用
  `+bot_quota 0 +bot_kick`。
- **HUD 多人菜单**：同时打开不支持，见 `docs/MODULE_CONTRACT.md`。

## 运行

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <item> nomapvalidation true +sv_lan 1
```

**必须用 Online gameinfo**，否则 addon 的 cfg 不执行。
