# 地图兼容性

**「能跑」不等于「完整支持」。** 这张表把四件事分开记录：

1. **加载** — addon 挂载、cfg 执行、`spawn_group_load` 成功
2. **创建** — `[npc] agents N/M` 找到实体
3. **索敌与移动** — `chase` / `move` 日志出现
4. **攻击** — `attack ... dmg` 造成真实伤害

只有 1–4 全部出现，才算「该地图通过基础验收」。

## 已验证

| 地图 | 加载 | 创建 | 索敌移动 | 攻击 | 备注 |
|---|---|---|---|---|---|
| `de_dust2` | ✅ | 4/4 | ✅ | ✅ `dmg 6` | 主力测试图，多回合 |
| `de_mirage` | ✅ | 4/4 | ✅ | ✅ `dmg 6` | 跨地图验收 |
| `de_inferno` | ✅ | 4/4 | ✅ | ✅ `dmg 6` | 第三个官方图 |
| `cs_office` | ✅ | 4/4 | ✅ | ✅ `dmg 6` / `dmg 3` | 人质图，室内走廊；护甲减伤可见 |
| `cs_italy` | ✅ | 4/4 | ✅ | ✅ `dmg 3` / `dmg 6` | 人质图，另一种布局 |

三张图用的是**同一份 Core、同一份 Integration、同一个 bootstrap vmap**，
只改启动参数里的 `+map`。

## 未验证

| 地图类型 | 状态 | 说明 |
|---|---|---|
| 其它官方爆破图（nuke / ancient / anubis / vertigo / train） | 未测 | 预期与上面三张一致，但没有证据 |
| 官方人质图（cs_office / cs_italy） | 未测 | 出生点与目标逻辑不同，可能影响 NPC 的摆放锚点 |
| 官方军备竞赛 / 死亡竞赛图 | 未测 | 回合结构不同，`OnRoundStart` 行为可能不一样 |
| 第三方 Workshop 地图 | 未测 | 地图自带脚本可能与框架的 `point_script` 冲突 |
| 自定义地图（自己的 vmap） | 未测 | 需要自己放 `npc_slot_N` 和 `point_script` |

## 不同环境的结论

| 环境 | 结果 |
|---|---|
| Listen server（`-steam -insecure -worldwide`） | ✅ 三张图都通过 |
| Dedicated + `customgamemode` | ❌ **VScript 不执行**，cfg 的 `say` 探针都不出现 |
| 带 CounterStrikeSharp + Metamod | 未测（框架本身不依赖它们） |
| 带 Bot-Improver（9 个插件） | 未测 |

## 怎么自己验一张新图

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map <地图名>
  customgamemode <addon_id> nomapvalidation true +sv_lan 1
```

按顺序看日志，第一个不出现的项就是问题所在：

```text
[npc] cfg loaded          ← 加载
[npc] agents 4/4          ← 创建
[npc] placed 4/4          ← 摆放
[npc] chase slot N        ← 索敌
[npc] move slot N         ← 移动
[npc] attack slot N dmg 6 ← 攻击
```

把结果按上面的四列填进来，开 issue 或者直接提 PR。

## 已知的地图相关限制

- **没有寻路**：靠直线 + 航点。狭窄走廊、多层楼梯、复杂拐角会让 NPC 卡住。
  三张验证图上的 `stuck` 都在 6–8 次 / 3 回合这个量级。
- **摆放锚点依赖玩家位置**：回合开始时围绕第一个合法玩家摆放，
  如果出生点空间极窄（比如某些人质图），NPC 可能被塞进墙里。
- **地图自带脚本**：如果地图本身有 `point_script`，需要确认两者的实体命名不冲突
  （默认前缀 `npc_slot_`，可以用 `slotNames` 改成别的）。

## 不要过度声称

下面这些说法目前**没有依据**：

- 「支持所有官方地图」
- 「在任何服务器上都能用」
- 「替代 GMod NextBot」

有依据的说法是：

> 在 listen server 上，三张官方地图（de_dust2 / de_mirage / de_inferno）
> 完整跑通了 NPC 的创建、索敌、移动、攻击、死亡和跨回合复活。

## 人质图数据（v1.4 验收）

| 地图 | stuck | recovered | persistent | blockedMoves |
|---|---|---|---|---|
| `cs_office` | 16 | 14（88%） | 0 | 1 |
| `cs_italy` | 38 | 33（87%） | 0 | 16 |

两张图都跑通了生成、摆放、索敌、移动、攻击、死亡、跨回合复活。

`cs_italy` 的 `blockedMoves=16` 明显高于其它图，说明室内窄空间里 NPC 之间的
间距约束开始起作用了 —— 但没有转化为 `persistentStuck`（仍是 0），
属于「挤但能走」，不是故障。

`dmg 3` 的出现是护甲减伤生效，`TakeDamage` 返回的是实际伤害，属于正常。

**注意**：人质图的 `stuck` 比例和爆破图不同（更多 mid 档），这反映的是地图几何，
不能据此判定移动算法退化。按评审要求，`near/mid/far` 分布只作为观察基线，不做跨图比较。