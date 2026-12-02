# Hello NPC — 5 分钟做出第一个自定义 NPC

这个示例只有一个目的：让你在**不改框架源码**的前提下，做出一个行为和默认不一样的 NPC。

## 三步

### 1. 构建脚本

```powershell
powershell -File examples/hello-npc/build.ps1
```

它会做三件事：

- 把 `dist/npc_core.vjs`（框架）拼到 `src/demo.vjs`（你的代码）前面
- 用 CS2 的 `resourcecompiler` 编译成 `.vjs_c`
- 生成 `examples/hello-npc/addon/`，一个能直接装的 addon

### 2. 装 addon

把 `examples/hello-npc/addon/` 复制到：

```text
<cs2>/content/csgo_addons/hello_npc/
```

（需要一个已存在的 Workshop item 作为载体，或者用 `customgamemode` 指向它。）

### 3. 启动

```text
cs2.exe -steam -insecure -console -condebug -worldwide
  -disable_workshop_command_filtering
  +game_type 3 +game_mode 0 +map de_dust2
  customgamemode <你的 addon id> nomapvalidation true +sv_lan 1
```

## 期望输出

```text
[npc] behavior registered: aggressive
[npc] behavior registered: hello
[npc] agents 4/4
[npc] placed 4/4
[hello-npc] slot 0 is running MY behaviour
[npc] attack slot 1 dmg 6 ...
[npc] attack slot 2 dmg 6 ...
[npc] attack slot 3 dmg 6 ...
```

**slot 0 不动不打**，另外三个照常追你。这就是「框架 + 你的行为」的最小闭环。

## 你自己的代码长什么样

`src/demo.vjs` 只有 8 行是真正属于你的：

```js
npcRegisterBehavior("hello", (agent, ctx) => {
    if (!agent._helloLogged) {
        agent._helloLogged = true;
        Console.Log("[hello-npc] slot " + agent.slot + " is running MY behaviour");
    }
    ctx.idle(agent);
});

npcSetup({ slots: 4, slotsConfig: { 0: { behavior: "hello" } } });
```

其余是框架提供的接线。

## 从这里往哪走

| 你想做的 | 改哪里 |
|---|---|
| 让它追人 | 行为里加 `ctx.findNearestTarget` + `ctx.moveTo` |
| 让它巡逻 | 见 `docs/BEHAVIOR.md` 的 `patrol` 例子 |
| 让它血厚 | `slotsConfig[0].maxHealth` |
| 让它跑得快 | `slotsConfig[0].speed` |
| 加第二个自定义 NPC | 再调一次 `npcRegisterBehavior`，给 slot 1 配上 |

## 如果不对

| 现象 | 检查 |
|---|---|
| 没有 `behavior registered: hello` | 你的 `npcRegisterBehavior` 调用在 `npcSetup` 之后？必须在之前 |
| slot 0 也在攻击 | `slotsConfig[0].behavior` 名字拼错 → 会回落 `aggressive` 并打日志 |
| `agents 0/4` | 地图里没有 `npc_slot_0..3` 实体，或 addon 没挂载 |
| NPC 看不见 | 模型没进 addon，或 `solid` 不是 2 |
| 游戏未响应 | 别用 `QueueAfterThinks` 自排队 |
