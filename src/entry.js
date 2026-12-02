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

// 运行时可改的配置：用 npc_config 写进 workshop 存档，下次启动自动读回。
// 存档是每个 addon 共享的一串字符，所以加前缀避免和别的脚本撞。
const NPC_SAVE_PREFIX = "npc:";

function npcLoadSavedConfig() {
    let raw = "";
    try {
        raw = Instance.GetSaveData() || "";
    } catch (e) {
        return;
    }
    if (raw.indexOf(NPC_SAVE_PREFIX) !== 0) return;

    try {
        const saved = JSON.parse(raw.substring(NPC_SAVE_PREFIX.length));
        if (saved && typeof saved === "object") {
            npcApplyConfig(saved);
            npcLog("loaded saved config from save data");
        }
    } catch (e) {
        npcLog("saved config is not valid JSON, ignored");
    }
}

// 配置里的数值字段。写错类型不会崩，但会让 NPC 行为变成 NaN，
// 所以在写入存档之前先挡掉。
const NPC_NUMBER_FIELDS = [
    "slots", "tickInterval", "speed", "sightRange", "attackRange",
    "attackDamage", "attackCooldown", "maxHealth", "bulletDamage",
    "waypointMax", "waypointRefresh", "minSpacing", "stuckTimeout",
    "stuckMinProgress", "stuckCooldown", "spawnRadius", "relinkRetryInterval",
];

function npcValidateConfig(cfg) {
    const errors = [];

    for (const key of NPC_NUMBER_FIELDS) {
        const v = cfg[key];
        if (v === undefined) continue;
        if (typeof v !== "number" || !isFinite(v) || v <= 0) {
            errors.push(key + ": expected a positive number");
        }
    }

    if (cfg.behavior !== undefined && typeof cfg.behavior !== "string") {
        errors.push("behavior: expected a string");
    }
    if (cfg.targetBots !== undefined && typeof cfg.targetBots !== "boolean") {
        errors.push("targetBots: expected true/false");
    }
    if (cfg.debug !== undefined && typeof cfg.debug !== "boolean") {
        errors.push("debug: expected true/false");
    }
    if (cfg.slotsConfig !== undefined && (cfg.slotsConfig === null || typeof cfg.slotsConfig !== "object")) {
        errors.push("slotsConfig: expected an object");
    }

    return errors;
}

function npcSaveConfig(json) {
    let parsed;
    try {
        parsed = JSON.parse(json);
    } catch (e) {
        npcLog("npc_config: not valid JSON");
        return false;
    }
    if (!parsed || typeof parsed !== "object") {
        npcLog("npc_config: expected a JSON object");
        return false;
    }

    const errors = npcValidateConfig(parsed);
    if (errors.length > 0) {
        npcLog("npc_config rejected -> " + errors.join("; "));
        return false;
    }

    try {
        Instance.SetSaveData(NPC_SAVE_PREFIX + JSON.stringify(parsed));
    } catch (e) {
        npcLog("npc_config: save failed " + String(e));
        return false;
    }
    npcLog("npc_config: saved, applies on next round start");
    return true;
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
    npcLoadSavedConfig();   // 存档里的配置先铺底
    npcApplyConfig(config);   // 调用方传入的配置覆盖它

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
