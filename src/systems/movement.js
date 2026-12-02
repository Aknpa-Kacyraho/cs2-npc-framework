// systems/movement.js — 航点移动与卡住检测
//
// 拼接顺序：第 6 个。依赖 util.js / registry.js。

function npcApplySpacing(agent, candidate) {
    let out = candidate;
    let pushed = false;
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
        pushed = true;
    }
    return { pos: out, pushed: pushed };
}

// NPC 的碰撞盒：约 32x32 宽，72 高。和 prop_dynamic 的模型尺寸一致。
const NPC_HULL_MINS = { x: -16, y: -16, z: 0 };
const NPC_HULL_MAXS = { x: 16, y: 16, z: 72 };

// 所有 NPC 实体，用于 trace 时忽略（NPC 之间靠 minSpacing 处理，不互相挡）。
function npcTraceIgnore(agent) {
    const list = [];
    if (agent.ent && agent.ent.IsValid()) list.push(agent.ent);
    for (const o of npcAgents) {
        if (o.slot === agent.slot) continue;
        if (o.ent && o.ent.IsValid()) list.push(o.ent);
    }
    return list;
}

// 单次 box trace，返回命中信息。
function npcTraceBox(agent, from, to) {
    try {
        const tr = Instance.TraceBox({
            start: { x: from.x, y: from.y, z: from.z + 2 },
            end: { x: to.x, y: to.y, z: to.z + 2 },
            mins: NPC_HULL_MINS,
            maxs: NPC_HULL_MAXS,
            ignoreEntity: npcTraceIgnore(agent),
        });
        if (tr) return tr;
    } catch (e) { }

    return { fraction: 1, end: to, didHit: false, normal: { x: 0, y: 0, z: 1 } };
}

// 沿目标方向走一步，撞墙时向左右偏转采样。
//
// 没有导航网格，这是最简单的绕行：0/±30/±60 度各试一次，
// 选能走最远的那个方向。代价是每步最多 5 次 trace，
// 只在直线走不通时才会走到多采样分支（见 npcMoveTowards）。
function npcSteer(agent, self, dirX, dirY, step) {
    const straight = npcTraceBox(agent, self, {
        x: self.x + dirX * step,
        y: self.y + dirY * step,
        z: self.z,
    });

    if (straight.fraction >= 0.999) {
        return {
            x: self.x + dirX * step,
            y: self.y + dirY * step,
            z: self.z,
        };
    }

    const angles = [30, -30, 60, -60];
    let best = straight;
    let bestFrac = straight.fraction;

    for (const deg of angles) {
        const rad = deg * Math.PI / 180;
        const cos = Math.cos(rad);
        const sin = Math.sin(rad);
        const ndx = dirX * cos - dirY * sin;
        const ndy = dirX * sin + dirY * cos;

        const tr = npcTraceBox(agent, self, {
            x: self.x + ndx * step,
            y: self.y + ndy * step,
            z: self.z,
        });

        if (tr.fraction > bestFrac) {
            bestFrac = tr.fraction;
            best = tr;
        }
        if (bestFrac >= 0.999) break;
    }

    // 沿碰撞法线反方向退让一点，避免停在碰撞面上导致下一帧重复碰撞。
    // 不要沿原方向继续插值：斜墙时那个点已经进墙了。
    const n = best.normal || { x: 0, y: 0, z: 0 };
    const margin = 0.25;
    return {
        x: best.end.x - n.x * margin,
        y: best.end.y - n.y * margin,
        z: self.z,
    };
}

// 向下找当前坐标的地面高度。
//
// 之前 z 一直用出生时的值，所以 NPC 上坡会陷进地里、下坡会悬空。
function npcGroundZ(agent, pos) {
    try {
        const tr = Instance.TraceLine({
            start: { x: pos.x, y: pos.y, z: pos.z + 24 },
            end: { x: pos.x, y: pos.y, z: pos.z - 160 },
            ignoreEntity: npcTraceIgnore(agent),
        });
        if (tr && tr.didHit) return tr.end.z;
    } catch (e) { }
    // 没有命中的地面。不要假装贴地成功，调用方自己决定是保持悬空还是跳过。
    return null;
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

    // 碰撞：撞墙时向左右采样绕行；贴地：向下找地面高度
    let next = npcSteer(agent, self, gdx / glen, gdy / glen, step);

    // coherence: spacing 改变了最终位置，刚才 steer 的碰撞保证已经失效。
    // 被其他 NPC 挤到墙里时退回 spacing 前的位置（那一版是 trace 过的）。
    const beforeSpacing = next;
    const spaced = npcApplySpacing(agent, next);
    if (spaced.pushed) {
        const check = npcTraceBox(agent, self, spaced.pos);
        if (check.fraction < 0.999) {
            npcStats.spacingBlocked++;
            if (npcMoveLogBudget > 0) {
                npcMoveLogBudget--;
                npcLog("spacing blocked slot " + agent.slot);
            }
            next = beforeSpacing;
        } else {
            next = spaced.pos;
        }
    } else {
        next = spaced.pos;
    }

    const ground = npcGroundZ(agent, next);
    if (ground !== null) next.z = ground;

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

        // persistentStuck：同一 NPC 连续卡住、且期间几乎没有位移。
        // 单次 stuck 多半是绕不过去；连续卡在同一处才说明真的走不动。
        const self = npcSafeOrigin(agent.ent);
        const moved = agent._stuckOrigin && self
            ? npcDist(self, agent._stuckOrigin)
            : 999;

        if (!agent._stuckOrigin || moved > 32) {
            agent._stuckOrigin = self ? { x: self.x, y: self.y, z: self.z } : null;
            agent._stuckStreak = 1;
        } else {
            agent._stuckStreak = (agent._stuckStreak || 0) + 1;
        }

        if (agent._stuckStreak >= 3) {
            npcStats.persistentStuck++;
            agent._stuckStreak = 0;
            agent._stuckOrigin = null;
            npcLog(
                "PERSISTENT_STUCK slot " + agent.slot +
                " at " + Math.round(self ? self.x : 0) + "," + Math.round(self ? self.y : 0)
            );
        }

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
