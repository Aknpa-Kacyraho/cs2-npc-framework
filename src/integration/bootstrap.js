// integration/bootstrap.js — 资源绑定
//
// 拼接顺序：第 3 个（在 util 之后、registry 之前）。
//
// 职责边界（评审 D-102）：
//   本文件只做「从世界/配置里找出 NPC 槽位」这件事。
//   它不知道 agent、状态机、tick、血量 —— 那些属于 Core。
//
// API：
//   npcBootstrap({ prefix?, count?, names? }) -> { slots, valid, errors }
//
//   slots: [{ index, name, ent }]
//   valid: 没有错误时为 true
//   errors: 字符串数组，便于日志和诊断
//
// 默认约定是 `<prefix><index>`（即 npc_slot_0），但调用方可以传显式 names 覆盖，
// 这样 Core 就不会被某一种命名绑死。

function npcBootstrapNames(config) {
    if (config.names && config.names.length > 0) return config.names.slice();

    const prefix = config.prefix || npcConfig.namePrefix;
    const count = config.count || npcConfig.slots;
    const out = [];
    for (let i = 0; i < count; i++) out.push(prefix + i);
    return out;
}

function npcBootstrap(config) {
    const cfg = config || {};
    const names = npcBootstrapNames(cfg);

    const slots = [];
    const errors = [];

    for (let i = 0; i < names.length; i++) {
        const name = names[i];
        const found = Instance.FindEntitiesByName(name);

        if (found.length === 0) {
            errors.push("missing:" + name);
            continue;
        }
        if (found.length > 1) {
            errors.push("duplicate:" + name + "x" + found.length);
            continue;
        }

        const ent = found[0];
        if (!ent.IsValid()) {
            errors.push("invalid:" + name);
            continue;
        }

        slots.push({ index: i, name: name, ent: ent });
    }

    return { slots: slots, valid: errors.length === 0, errors: errors };
}
