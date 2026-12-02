// entry.js — 装配、幂等、热重载
//
// 拼接顺序：最后。
//
// 幂等性（评审 P0）：
//   - npcInstall 只注册一次，重复调用直接返回。否则 OnBulletImpact 会叠加，
//     一颗子弹扣两次血。
//   - npcOnRoundStart 可以重复触发，只重定位和重置，不会生成第二批实体。
//   - npcOnRoundEnd 重复触发安全。
//
// 热重载（评审 7.4）：
//   tools 模式保存脚本会清空所有已注册回调，但全局变量保留。
//   所以 after 里必须把 npcInstalled 复位并重新注册，否则重载后事件全部失效。
//   agent 结构跨版本变更不做自动迁移：重载后统一重建 agent。

function npcApplyConfig(config) {
    if (!config) return;
    const anim = config.anim;
    Object.assign(npcConfig, config);
    if (anim) npcConfig.anim = Object.assign({}, NPC_DEFAULTS.anim, anim);
}

function npcInstall() {
    if (npcInstalled) {
        npcLog("install skipped (already installed)");
        return;
    }
    npcInstalled = true;

    npcRegisterBehavior("aggressive", npcBehaviorAggressive);
    Instance.OnBulletImpact(npcOnBulletImpactEvent);
    npcRegisterCommands();

    Instance.OnScriptReload({
        before: () => ({
            stats: Object.assign({}, npcStats),
            runtime: npcRuntime,
        }),
        after: (memory) => {
            // 回调已被清空，必须允许重新注册
            npcInstalled = false;
            if (memory) {
                Object.assign(npcStats, memory.stats || {});
                npcRuntime = memory.runtime || NPC_RUNTIME.UNINITIALIZED;
            }
            npcAgents.length = 0; // 结构可能变化，重建而不是迁移
            npcInstall();
            npcInitAgents();
            npcStartScheduler();
            npcLog("reloaded");
        },
    });

    npcLog("installed");
}

function npcSetup(config) {
    npcApplyConfig(config);

    const boot = npcBootstrap({
        prefix: npcConfig.namePrefix,
        count: npcConfig.slots,
        names: npcConfig.slotNames,
    });
    if (!boot.valid) npcLog("setup: " + boot.errors.join(", "));

    npcInitAgents(boot);
    npcInstall();
    npcRuntime = NPC_RUNTIME.UNINITIALIZED;
    npcStartScheduler();
    return npcConfig;
}

function npcPlaceAll() {
    const targets = npcFindTargets();
    if (targets.length === 0) {
        npcLog("no player anchor");
        return 0;
    }
    const base = npcSafeOrigin(targets[0]);
    if (!base) return 0;

    const now = Instance.GetGameTime();
    let placed = 0;

    for (const a of npcAgents) {
        if (!npcEnsure(a, now)) continue;

        const angle = (Math.PI * 2 * a.slot) / Math.max(1, npcAgents.length);
        const pos = {
            x: base.x + Math.cos(angle) * npcConfig.spawnRadius,
            y: base.y + Math.sin(angle) * npcConfig.spawnRadius,
            z: base.z,
        };

        try {
            a.ent.Teleport({ position: pos });
        } catch (e) {
            npcLog("place failed slot " + a.slot + " " + String(e));
            continue;
        }

        npcResetAgent(a, now);
        placed++;
    }

    npcLog("placed " + placed + "/" + npcAgents.length);
    return placed;
}

function npcOnRoundStart() {
    if (npcRuntime === NPC_RUNTIME.RUNNING) {
        npcLog("round start repeated, re-placing");
    }

    npcRuntime = NPC_RUNTIME.RESETTING;
    npcMoveLogBudget = 10;
    npcAttackLogBudget = 12;
    npcHitLogBudget = 12;

    if (npcAgents.length === 0) npcInitAgents();
    npcPlaceAll();

    npcRuntime = NPC_RUNTIME.RUNNING;
    npcLog("round start " + npcStatusString());
}

function npcOnRoundEnd() {
    npcLog("round end " + npcStatusString());
    npcLog(
        "MOVE_SUMMARY stuck=" + npcStats.stuck +
        " recovered=" + npcStats.recovered +
        " persistent=" + npcStats.persistentStuck +
        " near=" + npcStats.stuckNear +
        " mid=" + npcStats.stuckMid +
        " far=" + npcStats.stuckFar +
        " blockedMoves=" + npcStats.blockedMoves
    );
    npcKillAll("round_end");
    npcRuntime = NPC_RUNTIME.ROUND_END;
}

function npcGetVersion() {
    return NPC_VERSION;
}

function npcGetApiVersion() {
    return NPC_API_VERSION;
}

// 第三方 addon 应在 npcSetup 之前检查，避免 Core 已经创建部分实体才发现不兼容。
function npcRequireApi(minVersion) {
    if (NPC_API_VERSION < minVersion) {
        npcLog("API too old: core=" + NPC_API_VERSION + " required=" + minVersion);
        return false;
    }
    return true;
}

function npcStatus() {
    return npcStatusString();
}
