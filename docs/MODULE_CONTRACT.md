# 模块契约

三个模块（NPC / Weapon / HUD）对外的公共约定。
接入框架的 Mod 只需要遵守这几条，不需要读每个模块的实现。

## 1. 模块清单

| 模块 | 产物 | 状态 | 稳定 API |
|---|---|---|---|
| NPC | `dist/npc_core.vjs` 47KB | 已发布 v1.5.0 | 全部 |
| Weapon | `dist/weapon_core.vjs` 9KB | 实验 | 见下 |
| HUD | `dist/hud_core.vjs` 10KB | 实验 | 见下 |

**「实验」的含义**：接口会出现不兼容变更，变更时提升 API 版本号。
不是「不能用」，是「不要假设它永远长这样」。

### Weapon 的稳定度

| API | 稳定度 |
|---|---|
| `weaponRegisterEffect` / `weaponUnregisterEffect` | Stable |
| `weaponSetup` / `weaponGetApiVersion` / `weaponRequireApi` | Stable |
| `ctx.damage` / `ctx.originalDamage` / `ctx.isWeapon` | Stable |
| `match` / `apply` / `priority` 语义 | Stable |
| `damageFlags` / `abort` | 不支持（见 `WEAPON.md`） |

### HUD 的稳定度

| API | 稳定度 |
|---|---|
| `hudRegisterLayout` / `hudText` / `hudTexts` | Stable |
| `hudVisible` / `hudClass` | Stable |
| `hudOpen` / `hudClose` / `hudTick` | Stable |
| `hudToggleOnChat` | Stable（聊天命令入口） |
| `hudOnClick` / `hudInputCapture` | Stable（单客户端验证；多客户端隔离未验证） |
| `hudRefresh` / `hudStatusText` / `hudRequireApi` | Stable |
| `hudBindKeyExperimental` | Experimental |

**v1 承诺的是「显示 + 主动打开的菜单」，不是「按 H 开菜单」。**
`ClientCommand` 绑键在本机 listen server 上未验证成功，
远程客户端没有证据，所以只作为 Experimental 提供。

默认行为：**不自动抢鼠标**。菜单只在玩家主动打开时捕获输入，
关闭 / 点击 / 超时 / 断线 / 回合结束都会释放。

### HUD 多人菜单契约

```text
Stable:
- 聊天命令激活
- 单玩家菜单
- per-player 输入捕获
- 超时关闭
- 幂等关闭

已知限制:
- 多个玩家同时打开菜单不受支持
- 全局可见性 class 会影响所有玩家

Experimental:
- 键盘绑定激活
- 多人菜单可见性隔离
```

**为什么不能直接修**：问题不在菜单 API，而在 Panorama HUD 的可见性作用域。
`hudOpen` 目前同时设全局 class 和 per-player class，因为实测
per-player 的 `false` 覆盖全局 `true` 不可靠。A 关闭菜单会全局隐藏，B 也跟着消失。

如果要升级为 Stable，需要单独的最小测试：

| ID | 操作 | 预期 |
|---|---|---|
| MP-01 | A 打开 | A 可见 |
| MP-02 | B 打开 | A、B 都可见 |
| MP-03 | A 关闭 | A 隐藏，B 仍可见 |
| MP-04 | B 超时 | B 隐藏 |
| MP-05 | A 再打开 | 不影响 B |

五项全过才能改契约。

## 2. 装配幂等

每个模块都有安装入口，重复调用不会翻倍注册：

| 模块 | 入口 | 行为 |
|---|---|---|
| NPC | `npcInstall()` / `npcSetup(config)` | 重复调用只重新应用配置 |
| Weapon | `weaponInstall()` / `weaponSetup(config)` | 重复调用直接返回 |
| HUD | `hudInstall()` | 重复调用直接返回 |

不调用安装入口时，模块自己注册的事件不会生效。
HUD 的 `hudOnClick` 会按需注册事件，不依赖 `hudInstall`。

## 3. API 版本

三个模块各自有独立的 API 版本，**不共享**：

```js
npcGetApiVersion();      // 1
weaponGetApiVersion();   // 1
hudGetApiVersion();      // 1

npcRequireApi(1);        // true / false
weaponRequireApi(1);
hudRequireApi(1);
```

规则：

- API 版本只在**不兼容变更**时 +1
- 新增可选字段 / 新增函数不 +1
- 检查放在 `Setup` **之前**，避免模块已经创建对象才发现不兼容
- `RequireApi` 版本不足时返回 `false` 并打日志，不抛异常

## 4. 注册与覆盖

三个模块的注册函数行为一致：

```text
同名后注册覆盖先注册 → 打日志 → 返回 true
非法参数（空名、非函数、非对象）→ 打日志 → 返回 false
```

| 模块 | 注册函数 | 覆盖语义 |
|---|---|---|
| NPC | `npcRegisterBehavior(name, fn)` | 后注册赢 |
| Weapon | `weaponRegisterEffect(name, effect)` | 后注册赢 |
| HUD | `hudRegisterLayout(name, spec)` | 后注册赢 |

**不做「累积注册」**：同名两次注册不会变成两个实例。
需要组合时用不同名字 + 优先级（Weapon）或自己组合。

## 5. 错误隔离

```text
模块内部回调抛异常 → 捕获 → 记日志 → 继续下一个回调 / 继续游戏逻辑
```

已经验证过的：

| 场景 | 行为 |
|---|---|
| Weapon 的 `apply` 抛异常 | 跳过该效果，其它效果和伤害结算正常 |
| Weapon 的 `match` 抛异常 | 当作不匹配 |
| HUD 的点击回调抛异常 | 记日志，其它回调继续 |
| NPC 的行为函数抛异常 | 记日志，该 agent 本 tick 跳过 |

对外的注册 / 查询函数**不抛异常**，用返回值和日志表达失败。
唯一会抛的是调用方自己传进来又自己调用的函数。

## 6. 日志

统一前缀，方便过滤和排查：

```text
[npc] ...        NPC 模块
[weapon] ...     Weapon 模块
[hud] ...        HUD 模块
```

格式：`<前缀> <操作> <原因>`

```text
[weapon] effect 'throws' apply threw: Error: intentional
[hud] text main.line1 failed: ...
[npc] API too old: core=1 required=2
```

## 7. 独立构建

**产物是单文件**，`cs_script` 没有模块加载器。
每个模块的产物不能包含其他模块的任何符号。

构建脚本强制检查：

```text
dist/npc_core.vjs     不能出现 weaponRegisterEffect / hudRegisterLayout
dist/weapon_core.vjs  不能出现 npcSetup / hudRegisterLayout
dist/hud_core.vjs     不能出现 npcSetup / weaponRegisterEffect
```

运行时同样成立：加载其中一个模块，不需要其他模块存在。
这一点在 `examples/basic-weapon` 和 `examples/basic-hud` 各自独立跑通过。

## 8. 不做什么

明确不提供的，避免以后反复讨论：

| 不做 | 原因 |
|---|---|
| `npcHudBind()` / `weaponHudBind()` 之类跨模块绑定 | 预设业务组合会锁死 UI 自由 |
| 全局模块注册中心 / 依赖注入 | 三个模块而已，收益小于复杂度 |
| 统一配置系统 | 每个模块的配置形状不同，强行统一会互相牵制 |
| 自动刷新 HUD | 刷新时机属于 Mod 的业务逻辑 |
| HUD 视觉模板 | 框架只提供运行时，布局由 Mod 自己写 |

## 9. 自查清单

接入前逐条确认：

- [ ] 只引入一个模块，Mod 能独立运行
- [ ] 重复调用 `Setup`，实体和事件没有翻倍
- [ ] 注册函数传非法参数，返回 `false` 而不是抛异常
- [ ] 自己写的回调抛异常，游戏没有崩、其它效果照常
- [ ] 日志能按前缀区分来源
- [ ] 需要 HUD 时，布局文件、地图实体、打包规则三件事都做了
- [ ] 没有依赖「模块 A 一定存在」的隐式假设

## 10. 三个模块的组合方式

```text
        Mod / Game Mode
        业务逻辑 + 胶水
         /     |      \
      NPC   Weapon    HUD
     行为    效果     显示
```

组合是 Mod 的责任，框架只提供能力：

```js
// 这是 Mod 层代码，不是框架内置
const alive = npcCountAlive();
hudText("main", "line1", "agents: " + alive);
```

示例见 `examples/combined-demo/`。
## 11. 事件与共享资源所有权

`cs_script` 的多数事件是**单回调**：注册第二个会覆盖第一个，而且没有报错。
所以「谁拥有这个事件」必须写死，不能靠约定。

### 11.1 所有权表

| 资源 / 事件 | 所有者 | 所有权 | 注册方式 | 第三方规则 | 覆盖后果 |
|---|---|---|---|---|---|
| `OnModifyPlayerDamage` | Weapon | Exclusive | `weaponRegisterEffect` | 必须通过 Weapon API | 直接注册会替换 Weapon 的回调，伤害链失效 |
| `OnCustomHudClicked` | HUD | Exclusive | `hudOnClick` | 必须通过 HUD API | 直接注册会替换 HUD 的转发器 |
| `OnPlayerChat` | HUD | Exclusive | `hudToggleOnChat` | 必须通过 HUD API | 直接注册会替换 HUD 的命令处理 |
| `SetThink` / `SetNextThink` | NPC | Exclusive | `npcOnTick(interval, fn)` | **禁止直接调用** | 直接调用会替换 NPC 调度器，NPC 停止更新 |
| `OnRoundStart` | Mod | Exclusive | Mod 自己注册 | Mod 生命周期 | 后注册覆盖先注册 |
| `OnRoundEnd` | Mod | Exclusive | Mod 自己注册 | Mod 生命周期 | 同上 |
| `OnPlayerDisconnect` | Mod | Exclusive | Mod 自己注册 | Mod 生命周期 | 同上 |

### 11.2 为什么不是全部独占

`OnRoundStart` / `OnRoundEnd` / `OnPlayerDisconnect` 归 Mod 所有，
不是「框架拥有然后转发」—— 因为框架不知道 Mod 想在这些时机做什么。

同时用多个模块时，Mod 自己注册一次，然后分发：

```js
hudInstall({ manageEvents: false });   // HUD 不抢 OnRoundEnd

Instance.OnRoundEnd(() => {
    npcOnRoundEnd();
    hudCloseAll("main");
});
```

### 11.3 三种所有权类型

| 类型 | 含义 | 例子 |
|---|---|---|
| Exclusive | 只有一个回调，注册第二个会静默覆盖 | 上面表里的全部 |
| Managed | 模块内部持有，对第三方暴露注册 API | `npcOnTick`、`hudOnClick` |
| Shared | 引擎本身支持多订阅者 | 目前没有确认的例子 |

**不要根据事件名字推断所有权**。`OnPlayerChat` 听起来像「大家都能听」，
但实测只有第一个回调生效。

### 11.4 失败模式

| 行为 | 结果 |
|---|---|
| 第三方直接注册独占事件 | 模块静默失效，没有报错 |
| 第三方在 Mod 里注册两次同一事件 | 后者覆盖前者 |
| 模块在事件期间修改注册表 | 本次事件用快照，下次生效（Weapon 已验证） |

这条规则是 DEV-01 的直接产物：第三方示例写 `Instance.SetThink` 时，
arena 的 HUD 完全停止更新，而日志里没有任何错误。