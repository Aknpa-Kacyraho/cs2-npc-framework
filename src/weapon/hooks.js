// weapon/hooks.js — 伤害钩子与效果链
//
// 这个文件是武器模块唯一接触 Instance.OnModifyPlayerDamage 的地方。
// 实测：注册两个回调只有第一个触发，所以效果链必须在**一个**回调里跑完。
//
// 语义契约（对外公开，不要悄悄改）：
//   ctx.originalDamage  底层传入的伤害，只读，任何效果都不能改
//   ctx.damage          效果链当前的伤害，apply 通过返回值修改
//   apply 返回 undefined 或空对象 → 保持当前伤害
//   apply 返回 { damage: n } → 若 n 是有限正数则更新，否则忽略这次修改
//   apply 抛异常 → 记日志，跳过这个效果，继续下一个
//
// v1.0 不修改 damageFlags，不支持 abort。这两项要等单独验证。

function weaponMakeContext(event) {
    let weaponName = "";

    try {
        const w = event.weapon;
        if (w && w.GetData) weaponName = w.GetData().GetName() || "";
    } catch (e) {
        weaponName = "";
    }

    return {
        weaponName: weaponName,
        originalDamage: event.damage,
        damage: event.damage,
        hitGroup: event.hitGroup,
        player: event.player,
        inflictor: event.inflictor,
        // 给第三方用的工具：判断武器
        isWeapon: function (name) {
            return weaponName === name;
        },
    };
}

function weaponRunEffects(event, ctx) {
    const effects = weaponSortedEffects();
    let current = ctx.originalDamage;
    let changed = false;

    for (const eff of effects) {
        // 1. 条件匹配
        if (eff.match) {
            let matched = false;
            try {
                matched = eff.match(event, ctx) === true;
            } catch (e) {
                weaponStats.errors++;
                weaponLog("effect '" + eff.name + "' match threw: " + String(e));
                continue;
            }
            if (!matched) continue;
        }

        weaponStats.matched++;

        // 2. 执行
        let result;
        try {
            result = eff.apply(event, ctx);
        } catch (e) {
            weaponStats.errors++;
            weaponLog("effect '" + eff.name + "' apply threw: " + String(e));
            continue;
        }

        if (!result || typeof result !== "object") continue;

        // 3. 校验返回值
        if (result.damage !== undefined) {
            const d = result.damage;
            if (typeof d !== "number" || !isFinite(d) || d <= 0) {
                weaponStats.errors++;
                weaponLog("effect '" + eff.name + "' returned bad damage: " + String(d));
                continue;
            }
            current = d;
            ctx.damage = d;
            changed = true;
        }

        // damageFlags / abort 在 v1.0 被忽略
        if (result.damageFlags !== undefined || result.abort !== undefined) {
            if (weaponLogBudget > 0) {
                weaponLogBudget--;
                weaponLog("effect '" + eff.name + "' tried damageFlags/abort (ignored in v1.0)");
            }
        }
    }

    if (!changed) return undefined;
    weaponStats.modified++;
    return { damage: current };
}

function weaponOnDamageEvent(event) {
    if (!weaponConfig.enabled) return undefined;
    if (!event || !event.player) return undefined;

    weaponStats.events++;

    const ctx = weaponMakeContext(event);

    // NPC 的 TakeDamage 没有武器信息，直接放过
    if (!ctx.weaponName) return undefined;

    let result;
    try {
        result = weaponRunEffects(event, ctx);
    } catch (e) {
        // 兜底：效果链本身出错时绝不能让伤害结算崩掉
        weaponStats.errors++;
        weaponLog("effect chain threw: " + String(e));
        return undefined;
    }

    weaponDebug(
        "dmg " + ctx.weaponName +
        " " + ctx.originalDamage.toFixed(2) + " -> " + ctx.damage.toFixed(2)
    );

    return result;
}

function weaponInstall() {
    if (weaponInstalled) {
        weaponLog("install skipped (already installed)");
        return;
    }
    weaponInstalled = true;

    Instance.OnModifyPlayerDamage(weaponOnDamageEvent);
    weaponRegisterCommands();

    weaponLog("installed (api " + WEAPON_API_VERSION + ")");
}

function weaponSetup(config) {
    if (config) Object.assign(weaponConfig, config);
    weaponInstall();
    return weaponConfig;
}

function weaponStatus() {
    return (
        "events=" + weaponStats.events +
        " matched=" + weaponStats.matched +
        " modified=" + weaponStats.modified +
        " errors=" + weaponStats.errors +
        " effects=" + weaponListEffects().join(",")
    );
}

function weaponRegisterCommands() {
    Console.RegisterCheatCommand("weapon_status", () => {
        Console.Log("[weapon] " + weaponStatus());
    });

    Console.RegisterCheatCommand("weapon_list", () => {
        const names = weaponListEffects();
        if (names.length === 0) {
            Console.Log("[weapon] no effects registered");
            return;
        }
        for (const n of names) {
            Console.Log("[weapon] " + n + " priority " + weaponEffects[n].priority);
        }
    });
}

function weaponGetApiVersion() {
    return WEAPON_API_VERSION;
}

function weaponRequireApi(minVersion) {
    if (WEAPON_API_VERSION < minVersion) {
        weaponLog("API too old: core=" + WEAPON_API_VERSION + " required=" + minVersion);
        return false;
    }
    return true;
}
