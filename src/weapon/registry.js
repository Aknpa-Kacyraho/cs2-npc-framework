// weapon/registry.js — 效果注册
//
// cs_script 的 OnModifyPlayerDamage 只保留一个回调（实测：注册两个只有第一个触发）。
// 所以武器模块独占那一个回调，内部按 priority 依次跑所有效果。
// 这也是为什么 weaponRegisterEffect 不能自己去注册钩子。

function weaponLog(msg) {
    Console.Log("[weapon] " + msg);
}

function weaponDebug(msg) {
    if (weaponConfig.debug) weaponLog(msg);
}

// 注册一个伤害效果。
//
//   weaponRegisterEffect("double_ak", {
//       priority: 100,
//       match: (ctx) => ctx.weaponName === "weapon_ak47",
//       apply: (ctx) => ({ damage: ctx.damage * 2 }),
//   });
//
// ctx 是本模块构造的快照，字段见 weaponMakeContext。
// apply 返回 { damage?, damageFlags?, abort? }，或者什么都不返回表示不改。
function weaponRegisterEffect(name, effect) {
    if (typeof name !== "string" || name.length === 0) {
        weaponLog("registerEffect: bad name");
        return false;
    }
    if (!effect || typeof effect !== "object") {
        weaponLog("registerEffect " + name + ": expected an object");
        return false;
    }
    if (typeof effect.apply !== "function") {
        weaponLog("registerEffect " + name + ": apply must be a function");
        return false;
    }
    if (effect.match !== undefined && typeof effect.match !== "function") {
        weaponLog("registerEffect " + name + ": match must be a function");
        return false;
    }

    const priority = typeof effect.priority === "number" && isFinite(effect.priority)
        ? effect.priority
        : 0;

    weaponEffectSeq++;
    weaponEffects[name] = {
        name: name,
        priority: priority,
        seq: weaponEffectSeq,
        match: effect.match || null,
        apply: effect.apply,
    };

    weaponLog("effect registered: " + name + " (priority " + priority + ")");
    return true;
}

function weaponUnregisterEffect(name) {
    if (!weaponEffects[name]) return false;
    delete weaponEffects[name];
    weaponLog("effect removed: " + name);
    return true;
}

function weaponListEffects() {
    return Object.keys(weaponEffects).sort(
        (a, b) => weaponEffects[b].priority - weaponEffects[a].priority
    );
}

// 高优先级先跑；同优先级按注册顺序，不依赖对象遍历顺序。
function weaponSortedEffects() {
    const names = Object.keys(weaponEffects);
    names.sort(function (a, b) {
        const pa = weaponEffects[a].priority;
        const pb = weaponEffects[b].priority;
        if (pa !== pb) return pb - pa;
        return weaponEffects[a].seq - weaponEffects[b].seq;
    });
    return names.map((n) => weaponEffects[n]);
}
