// core/registry.js — 实体绑定与恢复
//
// 拼接顺序：第 3 个。依赖 state.js / util.js。
//
// 设计要点（来自评审）：
//   - Entity Registry 与 NPC 实例身份分开：slot 是身份，ent 是当前绑定
//   - generation 记录重绑次数，避免沿用失效实体的旧目标/计时
//   - 重绑按需执行 + 失败重试间隔，不要每个 tick 全量搜索

const NPC_BINDING = {
    BOUND: "BOUND",
    LOST: "LOST",
};

// 把全局默认和 slotsConfig[slot] 合并成这个 agent 自己的数值。
// Behavior 层以后要扩展的就是这里 —— 不同 NPC 类型只是不同的 stats。
function npcResolveStats(slot) {
    const over = (npcConfig.slotsConfig && npcConfig.slotsConfig[slot]) || {};

    function pick(key) {
        return over[key] !== undefined ? over[key] : npcConfig[key];
    }

    return {
        maxHealth: pick("maxHealth"),
        speed: pick("speed"),
        sightRange: pick("sightRange"),
        attackRange: pick("attackRange"),
        attackDamage: pick("attackDamage"),
        attackCooldown: pick("attackCooldown"),
        behavior: pick("behavior"),
    };
}

function npcMakeAgent(slot, name, ent) {
    const stats = npcResolveStats(slot);
    return {
        slot: slot,
        name: name || (npcConfig.namePrefix + slot),
        ent: ent,
        generation: 0,
        binding: ent ? NPC_BINDING.BOUND : NPC_BINDING.LOST,
        relinkAfter: 0,

        stats: stats,
        behavior: stats.behavior,
        state: NPC_STATE.IDLE,
        hp: stats.maxHealth,
        target: null,
        lastAttack: 0,

        goal: null,
        goalAt: 0,
        bestDist: 1e9,
        lastProgressAt: 0,
        stuckUntil: 0,

        anim: "",
    };
}

function npcInitAgents(boot) {
    if (npcAgents.length > 0) return npcAgents.length;

    const result = boot || npcBootstrap({
        prefix: npcConfig.namePrefix,
        count: npcConfig.slots,
        names: npcConfig.slotNames,
    });

    if (!result.valid) {
        npcLog("bootstrap errors: " + result.errors.join(", "));
    }

    for (const s of result.slots) {
        npcAgents.push(npcMakeAgent(s.index, s.name, s.ent));
    }

    npcLog("agents " + npcAgents.length + "/" + (result.slots.length + result.errors.length));
    return npcAgents.length;
}

// 按需恢复。调用方每 tick 都会问一次，但真正的查找受 relinkRetryInterval 限制。
function npcEnsure(agent, now) {
    if (agent.ent && agent.ent.IsValid()) {
        agent.binding = NPC_BINDING.BOUND;
        return true;
    }
    if (agent.binding === NPC_BINDING.LOST && now < agent.relinkAfter) return false;

    const found = Instance.FindEntitiesByName(agent.name);
    const ent = found.length > 0 && found[0].IsValid() ? found[0] : null;

    if (!ent) {
        if (agent.binding !== NPC_BINDING.LOST) {
            npcLog("entity lost slot " + agent.slot);
        }
        agent.binding = NPC_BINDING.LOST;
        agent.ent = null;
        agent.relinkAfter = now + npcConfig.relinkRetryInterval;
        return false;
    }

    agent.ent = ent;
    agent.binding = NPC_BINDING.BOUND;
    agent.generation++;
    npcStats.relinks++;

    // 新实例：丢掉可能属于旧实体的运行状态，避免沿用错误目标
    agent.target = null;
    agent.goal = null;
    agent.goalAt = 0;
    agent.bestDist = 1e9;
    agent.lastProgressAt = now;
    agent.stuckUntil = 0;

    npcLog("entity rebound slot " + agent.slot + " gen " + agent.generation);
    return true;
}

function npcAgentByName(name) {
    if (!name || name.indexOf(npcConfig.namePrefix) !== 0) return null;
    const slot = parseInt(name.substring(npcConfig.namePrefix.length), 10);
    if (isNaN(slot)) return null;
    for (const a of npcAgents) if (a.slot === slot) return a;
    return null;
}

function npcAliveCount() {
    let n = 0;
    for (const a of npcAgents) if (a.state !== NPC_STATE.DEAD && a.state !== NPC_STATE.CLEANUP) n++;
    return n;
}
