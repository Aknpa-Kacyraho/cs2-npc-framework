# 参与

这个项目的目标是让**别人**能用 CS2 的原生脚本做 NPC。所以最有价值的贡献不是加功能，是证明它能被用起来。

## 最有用的三种贡献

### 1. 在别的环境跑一遍

我目前只在 listen server 上验证过 `de_dust2` 和 `de_mirage`。如果你在下面这些环境跑通了（或者跑挂了），开个 issue 告诉我结果：

- 其它官方地图
- 自定义地图
- dedicated server（预期不工作，但想知道具体表现）
- 装了 CounterStrikeSharp / Metamod 的环境

### 2. 写一个自己的 behavior

不需要改 Core。按 `docs/BEHAVIOR.md` 写一个，然后：

- 如果它只对你的场景有用 → 放到你自己的 addon，不必提 PR
- 如果它对很多人有用（比如通用的「跟随友军」「守卫某区域」）→ 可以提 PR 放到 `examples/`

判断标准：**只对一张地图成立的逻辑不属于框架**。

### 3. 修文档的坑

如果你按 `docs/INSTALL.md` 走，卡在某一步，那就是文档的问题。
开 issue 说清楚「第几步、看到什么、期望什么」，比提代码更有用。

## 代码结构的边界

改代码前请先确认改动属于哪一层：

| 层 | 位置 | 什么该放这里 |
|---|---|---|
| Core | `src/core/` | 所有 NPC 都需要的东西：实体绑定、tick、生命周期、血量 |
| Integration | `src/integration/` | 把世界里的实体和 Core 连起来：bootstrap、行为注册表 |
| Systems | `src/systems/` | 具体机制：索敌、移动、攻击、动画 |
| Debug | `src/debug/` | cheat 命令 |
| Entry | `src/entry.js` | 装配、幂等、热重载 |

**不要往 Core 里塞具体玩法。** 出现地图名、区域名、"某种 NPC"的判断，就是越界了。

## 提 PR 前

```bash
node scripts/build.js
```

会检查：产物里没有 `import`/`export`、没有 `Instance.GetTime()`、关键入口函数存在。

如果是示例相关：

```powershell
powershell -File examples/hello-npc/build.ps1
```

确认能编译出 addon。

## 不要做的事

- **不要用 `QueueAfterThinks` 自排队做循环** —— 会让服务器失去响应，实测过两次
- 不要在人形模型上 `SetColor` / `Glow` —— 会渲染成巨大的红色 ERROR
- 不要假设 `Instance.GetTime()` 存在 —— 是 `GetGameTime()`
- 不要在 pawn 上调 `IsBot()` —— 在 controller 上
- 不要把框架写成「能替代 GMod NextBot」的宣传口径

## 本地开发

```bash
node scripts/build.js                    # 14 个源文件 → dist/npc_core.vjs
powershell -File examples/basic_npc/build.ps1    # → 可安装的 addon
powershell -File scripts/package.ps1     # → 发布 zip
```

编译 vmap 和 `.vjs_c` 需要 CS2 自带的 `resourcecompiler`，以及 **Online** 版的 `gameinfo.gi`
（WithBots 版会报 `FATAL ERROR: customnavsystem001`）。

## 授权

代码是 MIT。但你提交的模型、贴图、音效必须是**你有权分发**的。
不要提交从别的游戏或工坊包里提取的资源。
