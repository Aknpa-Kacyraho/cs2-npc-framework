// systems/targeting.js — 目标选择
//
// 拼接顺序：第 5 个。依赖 util.js。

function npcFindTargets() {
    const out = [];
    const players = Instance.FindEntitiesByClass("player");
    for (const p of players) {
        if (!p || !p.IsValid()) continue;

        let alive = false;
        try {
            alive = p.IsAlive();
        } catch (e) {
            alive = false;
        }
        if (!alive) continue;

        if (npcConfig.targetBots === false && npcIsBotPawn(p)) continue;
        out.push(p);
    }
    return out;
}

function npcPickTarget(agent, targets, range) {
    const self = npcSafeOrigin(agent.ent);
    if (!self) return null;

    let best = null;
    const sight = range && range > 0 ? range : agent.stats.sightRange;
    let bestD2 = sight * sight;

    for (const t of targets) {
        const tp = npcSafeOrigin(t);
        if (!tp) continue;
        const d2 = npcDist2(self, tp);
        if (d2 < bestD2) {
            bestD2 = d2;
            best = t;
        }
    }
    return best ? { target: best, dist2: bestD2 } : null;
}
