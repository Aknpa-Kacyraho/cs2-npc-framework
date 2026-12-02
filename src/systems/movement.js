// systems/movement.js — 航点移动与卡住检测
//
// 拼接顺序：第 6 个。依赖 util.js / registry.js。

function npcApplySpacing(agent, candidate) {
    let out = candidate;
    for (const o of npcAgents) {
        if (o.slot === agent.slot) continue;
        if (npcIsDead(o)) continue;
        if (!o.ent || !o.ent.IsValid()) continue;

        const other = npcSafeOrigin(o.ent);
        if (!other) continue;

        const d = npcDist(out, other);
        if (d >= npcConfig.minSpacing) continue;

        const dx = out.x - other.x;
        const dy = out.y - other.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const push = npcConfig.minSpacing - d;
        out = {
            x: out.x + (dx / len) * push,
            y: out.y + (dy / len) * push,
            z: out.z,
        };
    }
    return out;
}

function npcMoveTowards(agent, goalPos, now, dt) {
    const self = npcSafeOrigin(agent.ent);
    if (!self) return;

    if (!agent.goal || now - agent.goalAt >= npcConfig.waypointRefresh) {
        const dx = goalPos.x - self.x;
        const dy = goalPos.y - self.y;
        const len = Math.sqrt(dx * dx + dy * dy) || 1;
        const seg = Math.min(npcConfig.waypointMax, len);
        agent.goal = {
            x: self.x + (dx / len) * seg,
            y: self.y + (dy / len) * seg,
            z: self.z,
        };
        agent.goalAt = now;
    }

    const gdx = agent.goal.x - self.x;
    const gdy = agent.goal.y - self.y;
    const glen = Math.sqrt(gdx * gdx + gdy * gdy) || 1;
    const step = Math.min(agent.stats.speed * dt, glen);

    if (step < 0.5) {
        npcStats.blocked++;
        npcStats.blockedMoves++;
        if (npcMoveLogBudget > 0) {
            npcMoveLogBudget--;
            npcLog("move blocked slot " + agent.slot);
        }
        return;
    }

    let next = {
        x: self.x + (gdx / glen) * step,
        y: self.y + (gdy / glen) * step,
        z: self.z,
    };
    next = npcApplySpacing(agent, next);

    try {
        agent.ent.Teleport({ position: next });
    } catch (e) {
        npcLog("move failed slot " + agent.slot + " " + String(e));
        return;
    }

    npcStats.moved++;
    if (agent._wasStuck) {
        agent._wasStuck = false;
        npcStats.recovered++;
    }
    if (npcMoveLogBudget > 0) {
        npcMoveLogBudget--;
        npcLog("move slot " + agent.slot);
    }

    const newDist = npcDist(next, goalPos);
    if (newDist < Math.sqrt(agent.bestDist) - npcConfig.stuckMinProgress) {
        agent.bestDist = newDist * newDist;
        agent.lastProgressAt = now;
    } else if (now - agent.lastProgressAt > npcConfig.stuckTimeout) {
        npcStats.stuck++;
        if (newDist <= 200) npcStats.stuckNear++;
        else if (newDist <= 800) npcStats.stuckMid++;
        else npcStats.stuckFar++;
        agent.stuckUntil = now + npcConfig.stuckCooldown;
        agent.goal = null;
        agent.bestDist = 1e9;
        agent.state = NPC_STATE.IDLE;
        agent._wasStuck = true;
        // 诊断：区分"目标还在远处"和"已经到了但挤不进去"
        npcLog(
            "stuck slot " + agent.slot +
            " toTarget " + Math.round(newDist) +
            " toGoal " + Math.round(glen) +
            " blocked " + npcStats.blocked
        );
    }
}
