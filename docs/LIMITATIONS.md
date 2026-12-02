# 已知限制与环境要求

**先读这一页再决定要不要用。**

## 运行环境（最重要）

| 环境 | 状态 |
|---|---|
| **CS2 Listen Server**（`cs2.exe -steam -insecure -worldwide`） | ✅ 已实机验证 |
| CS2 Dedicated Server + `customgamemode` | ❌ **VScript 完全不执行**（工坊 cfg 的探针都不出现） |
| 官方地图 + 工坊 addon | ✅ de_dust2 验证 |
| 自定义地图 | ⚠️ 未验证 |
| 需要 CounterStrikeSharp | ❌ 不需要 |
| 需要 Metamod | ❌ 不需要 |

**如果你要开长期托管的专用服务器，这个框架目前用不了。**
这是产品级限制，不是配置问题。做 CSS 版本的 Runtime 是另一条路（v2.0 评估）。

## 能力边界

| 能力 | 状态 | 说明 |
|---|---|---|
| 寻路 / 避障 | ❌ | 直线 + 航点 + 间距。复杂地形会卡，`stuck` 约 6 次/3 回合 |
| 动画 | ⚠️ | 通道通了，但序列名要靠试（`vmdl_c` 里是哈希） |
| 运行时创建实体 | ❌ | 全部必须预置在 vmap |
| 玩家状态控制 | ❌ | 冻结、换模型、改速度需要 CSS 插件 |
| 控制原版 BOT | ❌ | BOT 的 AI 在 C++ 层，`cs_script` 没有接口 |
| 真实武器伤害 | ❌ | 见 `DAMAGE.md` |
| 多人同时多 NPC | ⚠️ | 4 个验证过，更多未测 |
| 地图切换后恢复 | ⚠️ | 实体随 vmap 卸载，换图后重新加载 |

## 已知会崩 / 会卡的做法

| 做法 | 后果 |
|---|---|
| `QueueAfterThinks` 自排队 | 每 tick 跑满 1024 回调，服务器失去响应（实测两次） |
| `Instance.GetTime()` | `TypeError`，`SetThink` 看起来"不触发" |
| `pawn.IsBot()` | 异常被吞，所有 BOT 当真人 |
| 人形模型 `SetColor`/`Glow` | 巨大红色 ERROR 模型 |
| `Entities.Spawn("npc_*")` | `bad classname` |
| 跨 addon 引用模型 | 运行时 `File not found`，橙色 ERROR |
| `solid 0` 的 NPC | 子弹打不中，`OnBulletImpact` 不触发 |

## 模型资源

- 人形模型在 `characters/models/<组>/<名>.vmdl`，**`models/player/` 在 CS2 里不存在**
- 模型必须打包进**你自己的 addon**（`publish_rules.txt` + addon 的 `gameinfo.gi` 都要 `characters`）
- CS2 基础游戏**没有** HL2 的怪物模型（`models/hl2/` 是空的）

## 资源与版权

框架代码 **v1.5.1 起是 PolyForm Noncommercial 1.0.0**（v1.5.0 及更早是 MIT）。
商业用途需要单独授权。但：

- 你打包进 addon 的模型/贴图/音效**不在框架协议范围内**
- Valve 的游戏资源、第三方（GMod 工坊）资源都有各自的授权
- 公开分发前必须逐个确认，不要默认"能跑就能发"

## 日志

`-condebug` 的 `console.log` 在 listen server 和 dedicated 下都经常不落盘。
可靠办法：`Console.ServerCommand("say ...")` 把状态发到客户端聊天。
