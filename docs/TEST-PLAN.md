# 测试计划

分三层：静态检查（不开游戏）、实机验收、回归。

## A. 静态检查（不启动游戏）

| ID | 检查 | 方法 |
|---|---|---|
| A1 | 框架源码允许有 `import`/`export`（构建期拼接用），但**拼接后的 `main.vjs` 只能有一行运行时 import** | `Select-String '^\s*(import\|export)'` |
| A2 | 没有 `Instance.GetTime()`（不存在，用 `GetGameTime()`） | 搜索 |
| A3 | 没有 `csPlayerPawn.IsBot()`（在 controller 上） | 搜索 `\.IsBot\(` 确认调用方是 controller |
| A4 | 没有 `SetAbsOrigin` / `FindAllByClassname`（不存在） | 搜索 |
| A5 | 没有 `QueueAfterThinks` 自排队（会卡死服务器） | 搜索 `QueueAfterThinks`，确认只做一次性 |
| A6 | vmap 里 NPC 的 `solid` 是 `2`（0 打不中） | 检查 vmap 实体 |
| A7 | 模型路径以 `characters/models/` 开头 | 检查 vmap 实体 |
| A8 | `publish_rules.txt` 含 `"include" "characters"` | 文件内容 |
| A9 | addon 的 `gameinfo.gi` 的 `VpkDirectories` 含 `characters` | 文件内容 |
| A10 | cfg 是 UTF-8 无 BOM | 前三字节不是 `EF BB BF` |

## B. 实机验收

启动：

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <id> nomapvalidation true +sv_lan 1
```

`gameinfo.gi` 必须是 **Online** 版本，WithBots 下工坊 cfg 不执行。

| ID | 日志关键字 | 期望 |
|---|---|---|
| B1 | `[npc] installed` | 脚本装载 |
| B2 | `[npc] agents 4/4` | 槽位全部找到 |
| B3 | `[npc] tick mode think interval 0.25` | tick 启动 |
| B4 | `[npc] placed 4/4` | 回合开始摆放 |
| B5 | `[npc] chase slot N` | 发现目标 |
| B6 | `[npc] move slot N` | 实际移动 |
| B7 | `[npc] attack slot N dmg 6 hp …` | 造成真实伤害 |
| B8 | `[npc] stuck slot N` | 卡住检测（不是错误） |
| B9 | `[npc] death slot N` / `cleanup slot N` | 生命周期 |
| B10 | 下一回合 `placed 4/4` 且 `dead` 计数继续累加 | 复活无残留 |
| B11 | 连续 3 回合无崩溃、游戏不卡 | 稳定性 |

如果 `-condebug` 不落盘，用 `Console.ServerCommand("say ...")` 把状态发到聊天。

## C. 回归（每次改 NPC 逻辑）

- B2 / B4 / B5 / B7 / B9 / B10
- 如果改了 vmap：重跑 B1–B4、A6–A9
- 如果改了 cfg：A10

## D. 危险写法（每次提交前搜一遍）

| 写法 | 后果 |
|---|---|
| `QueueAfterThinks` 自排队 | 服务器每 tick 跑满 1024 回调，游戏未响应 |
| `Instance.GetTime()` | `TypeError`，`SetThink` 看起来"不触发" |
| `pawn.IsBot()` | 异常被吞，所有 BOT 被当成真人 |
| 人形模型 `SetColor`/`Glow` | 巨大的红色 ERROR 模型 |
| `Entities.Spawn("npc_*")` | `bad classname`，实体创建失败 |
| `solid 0` 的 NPC | 子弹打不中，`OnBulletImpact` 不触发 |
| 跨 addon 引用模型 | 运行时 `File not found`，显示橙色 ERROR |
