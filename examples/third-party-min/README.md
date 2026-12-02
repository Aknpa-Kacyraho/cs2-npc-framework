# third-party-min — NPC 击杀 → HUD 通知

按 `docs/DEVELOPER.md` 从零做的一个最小 Mod。不是 combined-demo 的复制，
业务逻辑完全不同：

```text
2 个 NPC 被杀 → HUD 顶部弹一条通知 "Target eliminated (N left)" → 3 秒后消失
```

只用了两个模块：**NPC + HUD**。没有 Weapon，没有菜单，没有战斗系统。

## 结构

```text
examples/third-party-min/
├── src/mod.vjs                 约 80 行
├── panorama/.../toast.vxml     一个 Label
├── panorama/.../toast.css
├── make_vmap.py                2 NPC + 1 point_script + 1 custom_hud_layout
├── build.ps1                   拼 npc_core + hud_core + mod
└── maps/toast_bootstrap.vmap
```

产物 88KB（脚本 70KB）。

## 核心逻辑

```js
// NPC 没有死亡事件，只能轮询
npcOnTick(0.5, () => {
    const alive = npcCountAlive();
    if (alive < lastAlive) {
        hudText(LAYOUT, "message", "Target eliminated (" + alive + " left)");
        hudOpen(LAYOUT, 0, "toast", { capture: false, timeout: 3 });
    }
    lastAlive = alive;
});

// 超时关闭由调用方驱动
npcOnTick(0.5, () => hudTick());
```

通知是覆盖式的：新的通知调用 `hudOpen` 会重置 session 的 `until`，
不需要自己维护队列。

## 实机日志

```text
[npc] agents 2/2
[npc] scheduler started (0.25s)
[npc] npcOnTick registered interval=0.5 total=1
[npc] npcOnTick registered interval=0.5 total=2
[toast] ready, npc api 1 hud api 1
[toast] 1 down, 1 left
[toast] 1 down, 0 left
[toast] round start
```

RCON 杀两个 NPC，`survivors` 从 2 到 1 到 0，通知每次都显示 3 秒。

## DEV-01 的产出：文档缺口

这个示例是按「只读公开文档」写的，过程中发现三处缺口：

| 缺口 | 影响 | 建议 |
|---|---|---|
| `DEVELOPER.md` 没提 `npcOnTick` | 第三方会自己 `Instance.SetThink`，覆盖 NPC 调度器 | 第 8 节加一段 |
| `DEVELOPER.md` 没提 `SetThink` 单回调 | 同上，且是静默失败 | 同上 |
| `HUD.md` 的 `hudOpen` 没有 `capture` 参数说明 | 通知类面板会被误当成菜单（抢鼠标） | 补参数表 |

**这三条是 DEV-01 最有价值的部分**，比示例本身重要。

## 已知限制

- 通知只对 slot 0（玩家自己）。多人需要 `hudText` 的 per-player 版本，目前没做。
- 没有「击杀者判定」：谁杀的都算，因为 NPC 死亡不携带击杀者信息。
- NPC 不会复活：一轮只有 2 次通知。
- 依赖 `npcOnTick`（本轮新增），旧版 `npc_core.vjs` 没有这个函数。

## 构建

```powershell
node scripts/build.js
python examples/third-party-min/make_vmap.py
powershell -File examples/third-party-min/build.ps1
```

`scripts/check-examples.ps1` 会检查 vmap 引用和产物是否对得上。
