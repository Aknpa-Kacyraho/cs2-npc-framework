// core/lifecycle.js — 血量、死亡、清理、复活
//
// 拼接顺序：第 4 个。依赖 state.js / util.js / registry.js。
//
// 幂等性（评审 P0）：
//   - kill 已经 DEAD 的 agent → 只记日志，不重复累加
//   - cleanup 找不到实体 → 直接返回，不抛异常
//   - roundStart 重复调用 → 只重定位，不会生成第二批

function npcIsDead(agent) {
    return agent.state === NPC_STATE.DEAD || agent.state === NPC_STATE.CLEANUP;
}

function npcCleanup(agent, reason) {
    if (!agent.ent || !agent.ent.IsValid()) {
        npcLog("cleanup skipped slot " + agent.slot + " (no entity)");
        return;
    }
    try {
        agent.ent.Teleport({ position: { x: 0, y: 0, z: npcConfig.deadZ } });
    } catch (e) {
        npcLog("cleanup teleport failed slot " + agent.slot + " " + String(e));
    }
    npcStats.cleanups++;
    npcLog("cleanup slot " + agent.slot + " (" + reason + ")");
}

function npcKill(agent, reason) {
    if (!agent) return;
    if (npcIsDead(agent)) {
        npcLog("duplicate death ignored slot " + agent.slot);
        return;
    }

    agent.state = NPC_STATE.CLEANUP;
    agent.hp = 0;
    agent.target = null;
    agent.goal = null;
    npcStats.deaths++;
    npcLog("death slot " + agent.slot + " (" + reason + ")");

    if (npcConfig.anim.die) npcPlayAnim(agent, npcConfig.anim.die, false);
    npcCleanup(agent, reason);

    agent.state = NPC_STATE.DEAD;

    if (npcAliveCount() === 0 && npcRuntime === NPC_RUNTIME.RUNNING) {
        npcLog("all agents dead");
    }
}

function npcKillAll(reason) {
    for (const a of npcAgents) {
        if (!npcIsDead(a)) npcKill(a, reason);
    }
}

function npcDamage(agent, amount, reason) {
    if (!agent || npcIsDead(agent)) return;
    agent.hp -= amount;
    npcStats.hits++;
    if (npcHitLogBudget > 0) {
        npcHitLogBudget--;
        npcLog("hit slot " + agent.slot + " -" + amount + " hp " + agent.hp);
    }
    if (agent.hp <= 0) npcKill(agent, reason);
}

function npcResetAgent(agent, now) {
    agent.state = NPC_STATE.IDLE;
    agent.hp = agent.stats.maxHealth;
    agent.target = null;
    agent.goal = null;
    agent.goalAt = 0;
    agent.bestDist = 1e9;
    agent.lastProgressAt = now;
    agent.stuckUntil = 0;
    agent.anim = "";
    agent._engagedOnce = false;
    agent._wasStuck = false;
    agent._warnedBehavior = false;
}
