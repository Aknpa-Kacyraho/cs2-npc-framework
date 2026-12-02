// core/state.js — 状态常量与默认配置
//
// 拼接顺序：第 1 个。此文件只声明常量，不调用任何引擎 API。

const NPC_STATE = {
    IDLE: "IDLE",
    CHASE: "CHASE",
    ATTACK: "ATTACK",
    DEAD: "DEAD",
    CLEANUP: "CLEANUP",
};

// 运行时生命周期：防止 RoundStart / RoundEnd 重复触发造成重复生成
const NPC_RUNTIME = {
    UNINITIALIZED: "UNINITIALIZED",
    RUNNING: "RUNNING",
    ROUND_END: "ROUND_END",
    RESETTING: "RESETTING",
};

const NPC_DEFAULTS = {
    slots: 4,
    namePrefix: "npc_slot_",

    tickInterval: 0.25,

    speed: 110,
    sightRange: 1400,

    attackRange: 80,
    attackDamage: 6,
    attackCooldown: 2.5,
    attackEnabled: true,

    maxHealth: 100,

    // 简化伤害模型：每颗命中子弹扣固定值。不模拟武器差异 / 爆头 / 护甲。
    // 想要真实伤害需要 CounterStrikeSharp 桥接，见 docs/DAMAGE.md。
    bulletDamage: 25,

    targetBots: false,

    // 默认行为名；用 npcRegisterBehavior 注册，见 docs/BEHAVIOR.md
    behavior: "aggressive",

    anim: {
        idle: null,
        chase: null,
        attack: null,
        die: null,
    },

    waypointMax: 200,
    waypointRefresh: 0.5,
    minSpacing: 56,
    stuckTimeout: 6,
    stuckMinProgress: 12,
    stuckCooldown: 2,

    spawnRadius: 320,
    deadZ: -4096,

    relinkRetryInterval: 2,

    // 每个 slot 的覆盖配置，例如：
    //   slotsConfig: { 0: { maxHealth: 500, speed: 70, attackDamage: 20 } }
    // 没写的字段用上面的全局值。
    slotsConfig: {},

    // 显式实体名列表；留空则用 namePrefix + index
    slotNames: [],

    debug: false,
};
