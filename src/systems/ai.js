// systems/ai.js — agent 状态推进与默认行为
//
// 拼接顺序：第 9 个。依赖 registry / lifecycle / targeting / movement / combat / animation / behavior。
//
// 这里只做两件事：
//   1. 每 tick 检查 agent 是否还能跑（存活、实体有效、卡住冷却）
//   2. 把 agent 交给它自己的 behavior
//
// 「发现即追、进入范围就打」不是框架内置规则，而是注册成 "aggressive" 的行为。

// --- context passed to every behavior ---------------------------------
// 这里是使用者能用的全部工具。故意保持小：加大 API 等于加大维护负担。

const npcCtx = {
    now: 0,

    log: npcLog,

    // 找到最近的合法目标；range <= 0 时用 agent 自己的视野
    findNearestTarget: function (agent, range) {
        const r = range && range > 0 ? range : agent.stats.sightRange;
        const pick = npcPickTarget(agent, npcCtx.targets, r);
        return pick ? pick.target : null;
    },

    distanceTo: function (agent, target) {
        const a = npcSafeOrigin(agent.ent);
        const b = npcSafeOrigin(target);
        if (!a || !b) return -1;
        return npcDist(a, b);
    },

    face: function (agent, target) {
        // 只移动水平方向，保持 Z，避免把 NPC 推进地板
        const a = npcSafeOrigin(agent.ent);
        const b = npcSafeOrigin(target);
        if (!a || !b) return;
        npcMoveTowards(agent, b, npcCtx.now, 0);
    },

    moveTo: function (agent, target) {
        const b = npcSafeOrigin(target);
        if (!b) return;
        npcMoveTowards(agent, b, npcCtx.now, npcCtx.dt);
    },

    moveToPoint: function (agent, point) {
        npcMoveTowards(agent, point, npcCtx.now, npcCtx.dt);
    },

    attack: function (agent, target) {
        npcAttack(agent, target, npcCtx.now);
    },

    idle: function (agent) {
        if (agent.state !== NPC_STATE.IDLE) {
            agent.state = NPC_STATE.IDLE;
            agent.target = null;
            agent.goal = null;
            npcSyncAnim(agent);
        }
    },

    chase: function (agent, target) {
        if (agent.state !== NPC_STATE.CHASE) {
            agent.state = NPC_STATE.CHASE;
            // 只统计"首次交战"，否则 ATTACK/CHASE 来回切会让计数每拍 +1
            if (!agent._engagedOnce) {
                agent._engagedOnce = true;
                npcStats.selected++;
            }
            npcSyncAnim(agent);
        }
        agent.target = target;
    },

    // 回到出生点 / 指定点（给 GUARD、FLEE 用）
    retreatFrom: function (agent, target, distance) {
        const a = npcSafeOrigin(agent.ent);
        const b = npcSafeOrigin(target);
        if (!a || !b) return;
        const dx = a.x - b.x;
        const dy = a.y - b.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        npcMoveTowards(agent, {
            x: a.x + (dx / len) * distance,
            y: a.y + (dy / len) * distance,
            z: a.z,
        }, npcCtx.now, npcCtx.dt);
    },

    targets: [],
    dt: 0,
};

// --- default behavior --------------------------------------------------

// 「发现最近目标 → 走近 → 进入射程就攻击」
// 这是一个行为，不是规则。想换掉它：npcRegisterBehavior("aggressive", fn)
function npcBehaviorAggressive(agent, ctx) {
    const target = ctx.findNearestTarget(agent);

    if (!target) {
        ctx.idle(agent);
        return;
    }

    ctx.chase(agent, target);

    const dist = ctx.distanceTo(agent, target);
    if (dist >= 0 && dist <= agent.stats.attackRange) {
        agent.state = NPC_STATE.ATTACK;
        npcSyncAnim(agent);
        ctx.attack(agent, target);
        return;
    }

    ctx.moveTo(agent, target);
}

// --- tick --------------------------------------------------------------

function npcStepAgent(agent, targets, now, dt) {
    if (npcIsDead(agent)) return;
    if (!npcEnsure(agent, now)) return;

    if (now < agent.stuckUntil) {
        if (agent.state !== NPC_STATE.IDLE) {
            agent.state = NPC_STATE.IDLE;
            npcSyncAnim(agent);
        }
        return;
    }

    let behavior = npcGetBehavior(agent.behavior);

    if (!behavior) {
        behavior = npcBehaviorAggressive;
        if (!agent._warnedBehavior) {
            agent._warnedBehavior = true;
            npcLog("unknown behavior '" + agent.behavior + "' on slot " + agent.slot + ", using aggressive");
        }
    }

    npcCtx.now = now;
    npcCtx.dt = dt;
    npcCtx.targets = targets;

    try {
        behavior(agent, npcCtx);
    } catch (e) {
        npcLog("behavior error slot " + agent.slot + " (" + agent.behavior + "): " + String(e));
    }
}

function npcTick(dt) {
    if (npcRuntime !== NPC_RUNTIME.RUNNING) return;

    const targets = npcFindTargets();
    if (targets.length === 0) return;

    const now = Instance.GetGameTime();
    for (const a of npcAgents) {
        npcStepAgent(a, targets, now, dt);
    }
}
