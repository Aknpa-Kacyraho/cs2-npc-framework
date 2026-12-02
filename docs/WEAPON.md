# Weapon 模块

**状态：已实现，实验阶段，尚未发布。** API 版本 `1`。

这个模块做的是**现有武器的玩法扩展**，不是自定义武器。

| 能做 | 不能做 |
|---|---|
| 改伤害结算 | 改武器属性（`CSWeaponData` 只读） |
| 按武器 / 部位 / 状态触发效果 | 创建新武器类型（CS2 没有 SWEP） |
| 多效果按优先级组合 | 改模型 / 皮肤 |
| 单个效果异常隔离 | 改射速、后坐力 |

## 为什么必须独占伤害钩子

实测：注册两个 `OnModifyPlayerDamage`，**只有第一个会触发**。

```js
Instance.OnModifyPlayerDamage((e) => ({ damage: e.damage + 10 }));  // A
Instance.OnModifyPlayerDamage((e) => ({ damage: e.damage * 2 }));   // B
```

```text
[hookA] in=6.73  -> 16.73
（hookB 一条都没有）
```

所以模块独占那一个回调，内部按优先级跑所有效果。**不要自己再注册 `OnModifyPlayerDamage`**。

## 注册效果

```js
weaponRegisterEffect("double_ak", {
    priority: 100,                                        // 越大越先跑，默认 0
    match: (event, ctx) => ctx.isWeapon("weapon_ak47"),   // 可选，返回 true 才执行
    apply: (event, ctx) => ({ damage: ctx.damage * 2 }),  // 必须
});
```

| 字段 | 必填 | 说明 |
|---|---|---|
| `priority` | 否 | 数字，降序执行；相同优先级按注册顺序 |
| `match` | 否 | 返回 `true` 才执行；抛异常等于不匹配 |
| `apply` | **是** | 返回修改结果，或什么都不返回 |

同名效果后注册的覆盖先注册的，会打日志。

## `ctx` 里有什么

| 字段 | 说明 |
|---|---|
| `ctx.weaponName` | `weapon_ak47` 这类名字，NPC 伤害时为空字符串 |
| `ctx.originalDamage` | **只读**，底层传入的伤害 |
| `ctx.damage` | **流水值**，上一个效果处理后的伤害 |
| `ctx.hitGroup` | 命中部位编号 |
| `ctx.player` | 受害者 `CSPlayerPawn` |
| `ctx.inflictor` | 伤害来源（真实子弹时是开枪的人） |
| `ctx.isWeapon(name)` | 判断武器名 |

### `originalDamage` 和 `damage` 的区别（重要）

```text
原始伤害 = 30

效果 A（priority 200）：ctx.damage = 30 → 返回 60
效果 B（priority 100）：ctx.damage = 60 → 返回 65
最终伤害 = 65
```

每个效果看到的 `ctx.damage` 都是**上一个效果的结果**。
`ctx.originalDamage` 永远是 30，不参与修改。

**效果之间存在顺序依赖**，写效果时必须考虑这一点。

## 返回值语义

| 返回 | 行为 |
|---|---|
| `undefined` / `null` | 保持当前伤害 |
| `{}` | 保持当前伤害 |
| `{ damage: 50 }` | 若 50 是有限正数则更新 |
| `{ damage: -1 }` / `NaN` / `"50"` | **拒绝这次修改**，保留前一版伤害，打日志 |
| 抛异常 | 记日志，跳过这个效果，继续下一个 |

## 异常隔离

一个效果写错了不会拖垮整条链：

```text
[weapon] effect 'throws' apply threw: Error: intentional
[weapon] dmg weapon_hkp2000 36.64 -> 36.64    ← 伤害不变，正常结算
```

崩溃的只有那个效果，其他效果和伤害结算都不受影响。

## 注册表在事件期间被修改

一次伤害事件开始时，框架会**快照**本次参与的效果列表。
如果在 `apply` 里又调用 `weaponRegisterEffect`，新效果**从下一次伤害事件开始生效**。

这样避免「边遍历边修改」导致的不确定行为。

## 能力边界

| 能力 | v1.0 |
|---|---|
| 真实玩家子弹 | ✅ 支持 |
| 武器匹配 | ✅ 支持 |
| 伤害修改 | ✅ 支持 |
| 多效果组合 | ✅ 支持 |
| 优先级排序 | ✅ 支持 |
| 单效果异常隔离 | ✅ 支持 |
| `damageFlags` 修改 | ❌ 不支持（未验证） |
| `abort` / 取消伤害 | ❌ 不支持（未验证） |
| NPC 伤害修改 | ⚠️ **未验证**（不是不支持） |
| 环境伤害修改 | ⚠️ **未验证** |

**「未验证」不等于「不支持」**。NPC 和环境的伤害事件目前没有对应的测试数据，
所以不做承诺。

### 为什么 NPC 伤害改不了

```text
[w1] dmg=5 hit=-1 inf=worldent wpn=none
```

NPC 用 `TakeDamage({ damage })` 打的伤害，没有武器信息，模块直接放过。
要做「NPC 打出武器效果」，得给 `TakeDamage` 传 `inflictor`，但那会改击杀归属，
属于单独的技术验证。

## 重复注册

同名效果**后注册的覆盖先注册的**，只保留一个，并打日志：

```js
weaponRegisterEffect("crit", { priority: 100, apply: ... });   // 旧的
weaponRegisterEffect("crit", { priority: 100, apply: ... });   // 覆盖，剩这一个
```

`weaponListEffects()` 里同名只会出现一次。需要叠加两个不同的效果，
用两个名字 + 不同优先级，不要把同名注册当成追加。

## 契约测试

9 个断言，不需要游戏，跑构建产物：

```powershell
node tests/weapon_contract/test.js
```

```text
ok   W7-01 same name, later registration wins
ok   W7-01 only one effect remains
ok   W7-02 first event: new effect is not executed
ok   W7-02 first event: existing effect still ran
ok   W7-02 second event: new effect runs
ok   W7-02 second event: chain result includes B
ok   W7-03 undefined / {} / bad values / throw leave damage unchanged
ok   W7-03 errors were counted
ok   priority: descending, later effect sees the flowing value

passed 9, failed 0
```

覆盖的行为：

| 断言 | 对应契约 |
|---|---|
| W7-01 | 同名覆盖，只保留一个 |
| W7-02 | 事件开始时快照：本次注册的效果不在本次执行，下一次才生效 |
| W7-03 | `undefined` / `{}` / `-1` / `NaN` / `"50"` / 抛异常都不改伤害 |
| priority | 降序执行，后一个效果看到前一个的结果（`10 ×2 +5 = 25`） |

非法返回值是**拒绝当前效果的那次修改**，不是中止整个效果链 —— 后面的效果照常跑。
这条是第三方最容易被坑的地方，明确写死。

## 调试命令

需要 `sv_cheats 1`：

```text
weapon_status    统计 + 已注册效果列表
weapon_list      每个效果的名字和优先级
```

## 和 NPC 模块的关系

**没有代码依赖**，可以单独使用：

```text
dist/weapon_core.vjs    9.4KB   不引用任何 npc 函数
dist/npc_core.vjs       41KB    不引用任何 weapon 函数
```

两者各自有 API 版本（`weaponGetApiVersion()` / `npcGetApiVersion()`）。

同时使用时，它们会各自注册自己的事件钩子 —— 武器模块只碰
`OnModifyPlayerDamage`，NPC 模块碰 `OnBulletImpact` / `OnRoundStart` 等，不冲突。
