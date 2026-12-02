# API 兼容性

现有 API 版本：**1**（`npcGetApiVersion()`）。

## 承诺

| 承诺 | 含义 |
|---|---|
| 不破坏性改名 | `npcSetup` / `npcRegisterBehavior` / `npcOnRoundStart` 等名字不会再变 |
| 参数只增不减 | 新配置项加进去，旧调用照常工作 |
| 行为可预测 | 不悄悄改变已有字段的语义 |
| 版本可查 | `npcGetVersion()`（框架）/ `npcGetApiVersion()`（接口）分开 |

## 什么情况会升 API 版本

只有**公开接口不兼容**才升：

| 变化 | 升 API 版本？ |
|---|---|
| 新增 `npcRegisterBehavior` 这类函数 | 否 |
| 新增配置字段 | 否 |
| 修 bug 导致行为变化 | 否（但要写进 CHANGELOG） |
| 改已有函数参数的含义 | **是** |
| 删除或重命名公开函数 | **是** |
| 改 agent 对象结构且不兼容 | **是** |

现在的 `agent` 结构（`slot` / `hp` / `stats` / `state` / `target` …）算**半稳定**：
会加字段，不会删已有字段。

## 第三方 addon 应该怎么检查

```js
if (!npcRequireApi(1)) {
    throw new Error("NPC Framework API too old");
}
npcSetup({ slots: 4 });
```

检查必须在 `npcSetup()` **之前** —— 否则 Core 可能已经创建了部分实体。

## 配置兼容

`npc_config` 写进存档的 JSON 带 `schemaVersion`（当前 `1`）。

| 存档情况 | 行为 |
|---|---|
| 没有 `schemaVersion` | 按 v1 读 |
| `schemaVersion` = 1 | 正常读 |
| `schemaVersion` > 当前 | **拒绝覆盖**，记日志，用默认值启动 |

**不做自动迁移**。跨版本结构变化时，明确要求用户 `npc_config_clear`。

## 版本历史

| 版本 | 变化 |
|---|---|
| 1.0.0 | 首个发布 |
| 1.1.0 | 新增 `npcBootstrap` / `npcRegisterBehavior` / per-slot 配置 |
| 1.3.0 | 新增 `npcGetVersion` / `npcGetApiVersion` / `npcRequireApi` |
| 1.4.0 | 新增 `persistentStuck` 指标 |
| 1.4.1 | 修复 `cfg/maps` 缺失（订阅即玩） |
| 未发版 | 新增 `npc_config` / `npc_config_clear`（API 仍为 1） |

## 未来模块

Weapon 模块会用 `weapon*` 前缀，不复用 `npc*` 名字：

```js
weaponRegisterEffect(...)
weaponSetup(...)
weaponGetApiVersion()   // 独立版本号
```

**两个模块的 API 版本独立**。这样 Weapon 早期频繁变动不会拖累稳定的 NPC API。
