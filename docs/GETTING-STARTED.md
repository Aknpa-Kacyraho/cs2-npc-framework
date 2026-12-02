# 从零到第一个 NPC（约 10 分钟）

假设你只有 CS2 和这台电脑，没有任何前置知识。每一步都写了「你应该看到什么」，
没有看到就停下，去 `docs/TROUBLESHOOTING.md` 查对应现象。

---

## 第 1 步：拿到框架

```bash
git clone https://github.com/Aknpa-Kacyraho/cs2-npc-framework
cd cs2-npc-framework
node scripts/build.js
```

**应该看到**：

```text
ok      dist\npc_core.vjs
files   14
src     36029 bytes
out     37735 bytes
```

第一行 `ok` 不出现就是构建失败，把报错贴出来。

---

## 第 2 步：跑一遍官方示例（确认环境能用）

```powershell
powershell -File examples/basic_npc/build.ps1
```

**应该看到**：

```text
ok      ...\examples\basic_npc\addon
script  scripts/vscripts/build/npcbasic.vjs_c
map     maps/npc_bootstrap.vpk
bytes   51097
```

这一步会调用 CS2 自带的 `resourcecompiler`，所以**必须先装好 CS2**。

> 注意：编译 vmap 需要 **Online** 版 `gameinfo.gi`。WithBots 版会报
> `FATAL ERROR: customnavsystem001`。

---

## 第 3 步：装到游戏里

把 `examples/basic_npc/addon/` 复制到：

```text
<cs2>/content/csgo_addons/npcbasic/
```

然后启动：

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode npcbasic nomapvalidation true +sv_lan 1
```

（`customgamemode` 后面可以是工坊 id，也可以是本地 addon 目录名。）

**应该看到**（控制台或 `console.log`）：

```text
[npc] agents 4/4
[npc] installed
[npc] scheduler started (0.25s)
[npc] placed 4/4
[npc] attack slot 0 dmg 6 hp 94
```

进游戏后应该有 4 个 NPC 朝你走过来打你。

**停在这里确认能跑通**。跑不通就别往下走，先解决环境问题。

---

## 第 4 步：做你自己的 addon

```text
my_npc/
├── addoninfo.txt
├── gameinfo.gi
├── cfg/
│   └── maps/
│       └── de_dust2.cfg
└── scripts/
    └── vscripts/
        └── build/
            └── mynpc.vjs
```

**`addoninfo.txt`**（`maps` 决定从工坊菜单启动时进哪张图）：

```json
{
    maps = [ "de_dust2" ]
    IsPlayable = true
    IsTemplate = false
    HideInTools = false
}
```

**`gameinfo.gi`**：

```text
"GameInfo"
{
	AddonConfig
	{
		"VpkDirectories"
		{
			"include"		"characters"
			"include"		"models"
			"include"		"materials"
			"include"		"cfg"
			"include"		"maps"
			"include"		"scripts"
			"include"		"addoninfo.txt"
		}
		"AllowAddonDownload"		"1"
	}
}
```

**`cfg/maps/de_dust2.cfg`**（**这个是订阅即玩的关键**，没有它菜单启动不会加载任何东西）：

```text
sv_cheats 1
spawn_group_load npc_bootstrap
```

**`cfg/gamemode_custom_server.cfg`**（只有命令行启动时才执行，**不要**写 `spawn_group_load`）：

```text
sv_cheats 1
```

> 两个 cfg 都写 `spawn_group_load` 会导致两套 NPC。

---

## 第 5 步：写脚本

`scripts/vscripts/build/mynpc.vjs`：

```js
import { Instance, Console } from "cs_script/point_script";

// __RUNTIME__

// ===== 框架本体（把 dist/npc_core.vjs 的全部内容贴在这里）=====

// ===== 你的代码 =====
npcSetup({ slots: 4 });

Instance.OnRoundStart(() => {
    npcOnRoundStart();
    Console.Log("[my_npc] round started, behaviours: " + npcListBehaviors().join(","));
});

Instance.OnRoundEnd(() => npcOnRoundEnd());
```

> `cs_script` 没有模块加载器，所以框架必须是内联的。
> `examples/basic_npc/build.ps1` 就是自动做这件事的，可以直接抄。

编译成 `.vjs_c`：

```powershell
resourcecompiler.exe -i mynpc.vjs -game <cs2>/game/csgo -novpk
```

产物在 `game/csgo_addons/<编译目录>/maps/scripts/mynpc.vjs_c`，复制到
`scripts/vscripts/build/` 下。

---

## 第 6 步：换成你自己的行为

把 `npcSetup` 那段换成：

```js
npcRegisterBehavior("hello", (agent, ctx) => {
    if (!agent._logged) {
        agent._logged = true;
        Console.Log("[my_npc] slot " + agent.slot + " running MY behaviour");
    }
    ctx.idle(agent);
});

npcSetup({
    slots: 4,
    slotsConfig: {
        0: { behavior: "hello", maxHealth: 500 },
    },
});
```

**应该看到**：

```text
[npc] behavior registered: aggressive
[npc] behavior registered: hello
[my_npc] round started, behaviours: aggressive,hello
[my_npc] slot 0 running MY behaviour
[npc] attack slot 1 dmg 6 ...     ← 只有 1、2、3 在打你
```

如果 slot 0 也在攻击你 → behavior 没生效，看 `docs/TROUBLESHOOTING.md` 的「自定义 behavior 不生效」。

---

## 第 7 步：确认它在正确运行

三条 cheat 命令（需要 `sv_cheats 1`）：

```text
npc_status        每个 slot 的状态、血量、绑定代次
npc_relink        强制重绑实体
npc_reset         全部杀死并重新摆放
```

---

## 接下来读什么

| 你想做 | 读 |
|---|---|
| 写更复杂的行为（守卫、巡逻、逃跑） | `docs/BEHAVIOR.md` |
| 查某个函数的参数和默认值 | `docs/API.md` |
| 出问题了 | `docs/TROUBLESHOOTING.md` |
| 换成自己的模型 | `docs/MODELS.md` |
| 发到工坊 | `docs/WORKSHOP.md` |
| 哪些地图验证过 | `docs/MAP-COMPATIBILITY.md` |

## 三个最容易踩的坑

1. **`cfg/maps/<map>.cfg` 没放** → 订阅了但 NPC 不出现
2. **两个 cfg 都写 `spawn_group_load`** → 出现两套 NPC
3. **`solid` 不是 `2`** → 子弹打不中 NPC，`OnBulletImpact` 不触发

## 一句话

框架提供实体绑定、tick、生命周期、伤害和一组工具函数；
**「NPC 长什么样、怎么动、打不打人」全部由你的 behavior 决定**，
不需要改框架源码。
