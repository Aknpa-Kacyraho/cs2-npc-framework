// core/util.js — 距离计算、日志、BOT 判定
//
// 拼接顺序：第 2 个。依赖 state.js 的常量。

const npcConfig = Object.assign({}, NPC_DEFAULTS, { anim: Object.assign({}, NPC_DEFAULTS.anim) });

const npcAgents = [];
const npcStats = {
    selected: 0,
    moved: 0,
    blocked: 0,
    targetChanged: 0,
    stuck: 0,
    attacks: 0,
    damage: 0,
    kills: 0,
    deaths: 0,
    cleanups: 0,
    hits: 0,
    relinks: 0,
    stuckNear: 0,
    stuckMid: 0,
    stuckFar: 0,
    blockedMoves: 0,
    spacingBlocked: 0,
    recovered: 0,
    persistentStuck: 0,
};

let npcRuntime = NPC_RUNTIME.UNINITIALIZED;
let npcThinkLast = 0;
let npcInstalled = false;
let npcMoveLogBudget = 10;

// Mod 层的 tick 钩子（npcOnTick 注册），由 npcThink 每拍驱动。
const npcExternalTicks = [];
let npcTickRegisteredTotal = 0;
let npcTickUnregisteredTotal = 0;
let npcAttackLogBudget = 12;
let npcHitLogBudget = 12;

function npcLog(msg) {
    Console.Log("[npc] " + msg);
}

function npcDebug(msg) {
    if (npcConfig.debug) npcLog(msg);
}

function npcDist2(a, b) {
    const dx = a.x - b.x;
    const dy = a.y - b.y;
    const dz = a.z - b.z;
    return dx * dx + dy * dy + dz * dz;
}

function npcDist(a, b) {
    return Math.sqrt(npcDist2(a, b));
}

// CSPlayerPawn 没有 IsBot()，该标志在 CSPlayerController 上。
// 在 pawn 上调用会抛异常，被 try/catch 吞掉后会把所有 BOT 当成真人。
function npcIsBotPawn(pawn) {
    let ctrl;
    try {
        ctrl = pawn.GetPlayerController();
    } catch (e) {
        return false;
    }
    if (!ctrl) return false;
    try {
        return ctrl.IsBot();
    } catch (e) {
        return false;
    }
}

function npcSafeName(ent) {
    try {
        return ent.GetName();
    } catch (e) {
        return "";
    }
}

function npcSafeOrigin(ent) {
    try {
        return ent.GetAbsOrigin();
    } catch (e) {
        return null;
    }
}
