// weapon/state.js — 武器模块常量与默认配置
//
// 拼接顺序：紧跟 npc 的 state 之后。

// 武器模块独立于 NPC 的 API 版本：早期会频繁变动，不该拖累稳定的 NPC API。
const WEAPON_API_VERSION = 1;

const WEAPON_DEFAULTS = {
    // 关掉时整个伤害钩子直接短路，不跑任何效果
    enabled: true,
    debug: false,
};

const weaponConfig = Object.assign({}, WEAPON_DEFAULTS);

// 效果注册表：name -> { priority, match, apply }
const weaponEffects = {};
let weaponEffectSeq = 0;

const weaponStats = {
    events: 0,
    matched: 0,
    modified: 0,
    aborted: 0,
    errors: 0,
};

let weaponInstalled = false;
let weaponLogBudget = 20;
