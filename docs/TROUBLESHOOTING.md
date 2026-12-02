# 排错

按「现象 → 先看什么 → 常见原因」组织。每条都来自实际踩过的坑。

## NPC 完全不出现

**先看**：控制台有没有这几行

```text
[npc] agents 4/4
[npc] placed 4/4
```

| 看到什么 | 说明 | 下一步 |
|---|---|---|
| 一行都没有 | 脚本没跑 | 检查 cfg 是否执行（见下条） |
| `agents 0/4` | 脚本跑了，但没找到实体 | 见「agents 0」 |
| `agents 4/4` 但没有 `placed` | 还没进回合（热身期没有玩家锚点） | 等回合开始 |
| `placed 0/4` | 找到了实体但移动失败 | 看 `place failed` 日志 |

### cfg 没执行

**先看**：聊天/控制台有没有 `[npc] cfg loaded`（如果你在 cfg 里加了 `say`）。

没有的话：

1. `gameinfo.gi` 是不是 **WithBots** 版？工坊 cfg 在 WithBots 下**不执行**
2. 是不是 **dedicated** 服务器？dedicated + `customgamemode` 下 VScript 完全不跑
3. cfg 文件是不是 **UTF-8 带 BOM**？带 BOM 会让所有命令失效，且不报明显错误
4. 启动参数里有没有 **`-disable_workshop_command_filtering`**？没有的话工坊命令被过滤

### agents 0

实体名对不上。默认约定是 `npc_slot_0` … `npc_slot_N`。

```js
// 显式命名，绕过前缀约定
npcSetup({ slotNames: ["guard_a", "guard_b"] });
```

也可以先用 `npcBootstrap` 单独验证：

```js
const b = npcBootstrap({ prefix: "npc_slot_", count: 4 });
Console.Log(JSON.stringify(b.errors));
// ["missing:npc_slot_0", ...]
```

---

## NPC 是橙色的 ERROR 模型

模型没进 addon。

1. 模型路径是不是 `characters/models/<组>/<名>.vmdl`？
   **`models/player/...` 在 CS2 里不存在**
2. 模型文件是不是放在 `content/csgo_addons/<addon>/characters/` 下？
3. `publish_rules.txt` 有没有 `"include" "characters"`？
4. addon 自带的 `gameinfo.gi` 里 `VpkDirectories` 有没有 `characters`？

验证方法：打包后看工坊 VPK 的条目数。加了模型应该从个位数涨到几十。

---

## NPC 看不见，但日志正常

看控制台有没有：

```text
Failed loading resource "characters/models/..." (ERROR_FILEOPEN: File not found)
```

有的话是资源没进包（同上）。

没有的话检查：

- `prop_dynamic` 的 `solid` 是不是 `2`？`0` 时子弹打不中，但不影响可见性
- NPC 是不是被摆到了墙里或地下？看 `placed` 日志里的坐标

---

## 子弹打不死 NPC

`solid` 必须是 `2`。

`solid 0` 的 prop 不会触发 `OnBulletImpact`，NPC 收不到伤害。

另外默认 `bulletDamage` 是 25，血量 100 → 4 枪。想更耐打就调 `maxHealth`。

---

## 自定义 behavior 不生效

**按顺序检查**：

1. `npcRegisterBehavior` 是不是在 `npcSetup` **之前**调用？
   `npcSetup` 会注册默认的 `aggressive`，如果你在它之后注册同名会覆盖；但**自定义名字**必须在配置用到之前存在。
2. `slotsConfig[slot].behavior` 名字拼对了吗？
   拼错会回落 `aggressive`，并打一行：
   ```text
   [npc] unknown behavior 'gard' on slot 0, using aggressive
   ```
3. behavior 函数有没有抛异常？
   抛了会打：
   ```text
   [npc] behavior error slot 0 (guard): ...
   ```
   注意：异常只影响那一拍，不会停掉整个循环。

---

## 游戏未响应 / 卡死

**最常见原因**：用 `QueueAfterThinks` 自排队做循环。

```js
// ✗ 这会让服务器失去响应
function loop() { step(); Instance.QueueAfterThinks(loop); }
```

`QueueAfterThinks` 的回调里再排一个，会在**同一 tick** 继续执行，跑满每 tick 1024 次预算，
CPU 打满。常驻循环必须用 `SetThink` + `SetNextThink`。

其他可能：

- 某个 behavior 里写了死循环
- 每 tick 创建大量实体

---

## NPC 原地不动 / 一直卡住

**先看**：`stuck` 日志

```text
[npc] stuck slot 0 toTarget 1523 toGoal 200 blocked 0
```

| 字段 | 含义 |
|---|---|
| `toTarget` | 到目标的距离 |
| `toGoal` | 到当前航点的距离（正常应该 ≤ 200） |
| `blocked` | 因距离过近被跳过移动的累计次数 |

- `toTarget` 很大 + `toGoal` 正常 → 真卡住，被地形挡住
- `toTarget` 很小 → 已经到了但挤不进去（多个 NPC 抢位置）
- `blocked` 持续增长 → 间距约束太紧，调小 `minSpacing`

**没有寻路**是已知限制。复杂地形卡住属于预期行为，不是 bug。

---

## 换地图后不正常

**先看**：`Mounting addon` 和 `spawn_group_load` 有没有执行。

- 官方地图之间切换应该都能工作（de_dust2 / de_mirage 已验证）
- 自定义地图未验证
- 换图会重新执行一遍 Host 的初始化，NPC 会重新生成

---

## 更新框架后旧 addon 报错

`v1.0` → `v1.1` 的兼容性：

| 变化 | 影响 |
|---|---|
| 新增 `npcBootstrap` / `npcRegisterBehavior` | 不影响旧代码 |
| `npcSetup` 内部改用 bootstrap | `agents N/M` 的 M 现在是「槽位总数」而不是 `slots` 配置值 |
| 新增 per-slot 配置 | 不配置就用全局默认 |
| `agent` 结构加了 `behavior` / `stats` 字段 | 只读旧字段的代码不受影响 |

**热重载不做结构迁移**：跨版本 `OnScriptReload` 会重建 agent，旧的自定义字段会丢。

---

## 想确认框架到底在跑什么

```text
npc_status        # 统计 + 每个槽位的状态/血量/绑定代次
npc_relink        # 强制重绑实体
npc_reset         # 全部杀死并重新摆放
```

需要 `sv_cheats 1`。

---

## 日志根本不落盘

`-condebug` 在 listen server 和 dedicated 下都经常不写 `console.log`。

可靠替代：在脚本里把状态发到聊天

```js
Console.ServerCommand("say [npc] " + msg);
```

客户端聊天框一定能看到。
