# 真人验收清单

自动化测试覆盖不到的三条链路。**没有执行的项目必须标 `NOT TESTED`，不能默认 PASS。**

## 测试环境记录

每轮验收先填这段，不填的话结果无法复现：

```text
日期:
人员:
CS2 版本:
框架版本:          v1.5.0 / v1.5.x
工坊 item:
地图:
启动参数:
游戏日志路径:
```

启动方式（所有验收项通用）：

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <item> nomapvalidation true +sv_lan 1
```

**必须用 Online gameinfo**，否则 addon 的 cfg 不执行（`execing maps/de_dust2.cfg` 不会出现）。

---

## 1. CD-03-B：真人击杀 NPC

**目的**：确认「伤害 → 死亡 → 计数」在真实子弹下是连起来的。
自动化只验证了 `npc_kill` 直接杀，没验证玩家开枪那一段。

### 步骤

1. 进地图，等聊天栏出现 `[arena] type !arena to open the menu`
2. 确认四个 `ctm_heavy` NPC 出现在你周围（200 单位内）
3. 走到能看清 NPC 的位置
4. 用 AK47 打一个 NPC，直到它倒下

### 预期

| 观察点 | 预期 |
|---|---|
| 第一枪命中 | 日志 `[npc] hit slot 0 -45 hp 15` |
| 第二枪命中 | 日志 `[npc] death slot 0 (bullet)` + `cleanup` |
| HUD | `survivors: 3`、`kills: 1` |
| 再打一个 | `survivors: 2`、`kills: 2` |
| 重复打已死的 | 不再扣减，日志无第二次 `death slot 0` |

### 记录

```text
实际结果:
证据（日志片段 / 截图）:
判定: PASS / FAIL / NOT TESTED
备注:
```

### 常见失败

| 现象 | 可能原因 |
|---|---|
| 打中没有 `hit` 日志 | 打的是 BOT，不是 NPC |
| 有 `hit` 但血不掉 | `bulletDamage` 配置为 0 |
| 死了但 HUD 不变 | `npcOnTick` 没跑（检查 `hook total=`） |

---

## 2. Weapon + HUD：伤害显示

**目的**：确认 Weapon 模块算出的伤害能传到 HUD。
示例：`examples/combined-weapon-hud`。

### 步骤

1. 用 `dmg` 示例的 addon 启动（或把 `dmg_bootstrap` 放进测试工坊包）
2. 进地图，等 `[dmg] ready, weapon api 1 hud api 1`
3. 让 BOT 打中你（站着不动，或走进交火区）
4. 观察屏幕右下角

### 预期

| 观察点 | 预期 |
|---|---|
| 受伤 | 日志 `[dmg] 27 from weapon_glock` |
| HUD | 右下角出现 `LAST DAMAGE / -27 / weapon_glock` |
| 3 秒后 | 面板消失 |
| 连续受伤 | 数字更新，计时重置 |

### 记录

```text
实际结果:
证据:
判定: PASS / FAIL / NOT TESTED
备注:
```

**注意**：`event.player` 是**受害者**，所以显示的是「你受到的伤害」。
如果你打 BOT，面板不会动 —— 这是设计，不是 bug。

---

## 3. MP-01~MP-05：多人菜单隔离

**目的**：确认两个玩家同时开菜单时互不影响。
需要**两个真实客户端**（不是 BOT）。

### 步骤

1. 启动 dedicated server 或 listen server，两个客户端加入
2. 两个玩家都输入 `!arena`
3. 按下面五项逐一验证

### 五项检查

| ID | 操作 | 预期 |
|---|---|---|
| MP-01 | A 打开菜单 | A 可见 |
| MP-02 | B 打开菜单 | A、B 都可见 |
| MP-03 | A 关闭菜单 | A 隐藏，**B 仍可见** |
| MP-04 | B 超时 | B 隐藏 |
| MP-05 | A 再打开 | 不影响 B |

### 记录

```text
MP-01:
MP-02:
MP-03:
MP-04:
MP-05:
整体判定: PASS / FAIL / NOT TESTED
备注:
```

### 已知风险

当前实现同时设了全局 class 和 per-player class。
如果 MP-03 失败（A 关闭导致 B 也消失），说明全局 class 在起作用，
需要改成纯 per-player 或独立布局。

---

## 判定规则

| 状态 | 含义 |
|---|---|
| `PASS` | 所有预期都观察到，有日志或截图 |
| `FAIL` | 至少一项预期没出现 |
| `NOT TESTED` | 没有执行 |
| `BLOCKED` | 环境不满足（缺客户端、缺版本） |

**不要因为「没发现问题」就写 PASS。** 没执行就是 `NOT TESTED`。

## 一轮验收之后

把结果追加到 `docs/VERIFIED.md`，并在 `docs/EVIDENCE_INDEX.md` 里
把对应的 EV 条目从 `UNVERIFIED` 改成 `VERIFIED`（或 `PARTIAL`）。

如果发现新问题，先记到本文档的「常见失败」，再决定是修代码还是补文档。
