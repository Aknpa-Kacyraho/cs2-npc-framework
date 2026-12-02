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

// 允许出现在 npc_config 里的字段。白名单之外的键直接拒绝，
// 避免拼错的键悄悄写进存档、让用户以为生效了。
const NPC_CONFIG_WHITELIST = {
    schemaVersion: true,
    slots: true,
    namePrefix: true,
    slotNames: true,
    tickInterval: true,
    speed: true,
    sightRange: true,
    attackRange: true,
    attackDamage: true,
    attackCooldown: true,
    attackEnabled: true,
    maxHealth: true,
    bulletDamage: true,
    targetBots: true,
    behavior: true,
    slotsConfig: true,
    anim: true,
    waypointMax: true,
    waypointRefresh: true,
    minSpacing: true,
    stuckTimeout: true,
    stuckMinProgress: true,
    stuckCooldown: true,
    spawnRadius: true,
    deadZ: true,
    relinkRetryInterval: true,
    debug: true,
};

function npcValidateConfig(cfg) {
    const errors = [];

    for (const key of Object.keys(cfg)) {
        if (!NPC_CONFIG_WHITELIST[key]) {
            errors.push("unknown field: " + key);
        }
    }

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
    // 事务式：解析 → 校验 → 写存档。任何一步失败都不改动运行中的配置。
    let parsed;
    try {
        parsed = JSON.parse(json);
    } catch (e) {
        npcLog("npc_config: not valid JSON");
        return false;
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
        npcLog("npc_config: expected a JSON object");
        return false;
    }
    if (Object.keys(parsed).length === 0) {
        npcLog("npc_config: empty object, nothing to do");
        return false;
    }

    const errors = npcValidateConfig(parsed);
    if (errors.length > 0) {
        npcLog("npc_config rejected -> " + errors.join("; "));
        return false;
    }

    if (parsed.schemaVersion === undefined) parsed.schemaVersion = NPC_CONFIG_SCHEMA;

    try {
        Instance.SetSaveData(NPC_SAVE_PREFIX + JSON.stringify(parsed));
    } catch (e) {
        npcLog("npc_config: save failed " + String(e));
        return false;
    }

    npcLog("npc_config: saved (schema " + parsed.schemaVersion + "), applies on next round start");
    return true;
}

// 清持久化覆盖，并把运行中的配置恢复成框架默认值。
function npcClearConfig() {
    try {
        Instance.SetSaveData("");
    } catch (e) {
        npcLog("npc_config_clear: save data clear failed " + String(e));
    }
    Object.assign(npcConfig, NPC_DEFAULTS, { anim: Object.assign({}, NPC_DEFAULTS.anim) });
    npcLog("npc_config_clear: persisted override removed, defaults restored");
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

        // 贴着地面生成。直接用玩家的 z 会让 NPC 悬空或埋进斜坡，
        // 玩家既看不到也打不到。找不到地面时保留玩家高度。
        const ground = npcGroundZ(a, pos);
        if (ground !== null) pos.z = ground;

        try {
            a.ent.Teleport({ position: pos });
            npcLog("place slot " + a.slot + " at " +
                Math.round(pos.x) + "," + Math.round(pos.y) + "," + Math.round(pos.z));

            // 诊断：只在 debug 模式下算玩家距离，避免每回合刷屏。
            // 三维距离和水平距离分开，坡道/二楼能看出是哪一种。
            if (npcConfig.debug) {
                const dx = pos.x - base.x;
                const dy = pos.y - base.y;
                const dz = pos.z - base.z;
                const horiz = Math.sqrt(dx * dx + dy * dy);
                const full = Math.sqrt(horiz * horiz + dz * dz);
                npcLog("place dist slot " + a.slot +
                    " player " + Math.round(base.x) + "," + Math.round(base.y) + "," + Math.round(base.z) +
                    " horizontal " + Math.round(horiz) +
                    " full " + Math.round(full) +
                    " dz " + Math.round(dz));
            }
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
        " blockedMoves=" + npcStats.blockedMoves +
        " spacingBlocked=" + npcStats.spacingBlocked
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

// 还活着的 agent 数量。Mod 层用它做 HUD 显示 / 胜利条件，
// 不需要自己去数实体。
function npcCountAlive() {
    return npcAliveCount();
}
