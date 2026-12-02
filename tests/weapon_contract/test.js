// Weapon module contract tests (W7-01 / W7-02 / W7-03).
//
//   node tests/weapon_contract/test.js
//
// No test framework: the cs_script runtime is mocked with plain objects and the
// built single-file artefact is loaded through new Function. This is the
// smallest thing that can prove the documented behaviour, and it runs anywhere.

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const ARTEFACT = path.join(ROOT, "dist", "weapon_core.vjs");

if (!fs.existsSync(ARTEFACT)) {
    console.error("missing " + ARTEFACT + " — run: node scripts/build.js weapon");
    process.exit(1);
}

const source = fs.readFileSync(ARTEFACT, "utf8");

let passed = 0;
let failed = 0;
const logs = [];

function check(name, condition, detail) {
    if (condition) {
        passed++;
        console.log("ok   " + name);
    } else {
        failed++;
        console.log("FAIL " + name + (detail ? "  (" + detail + ")" : ""));
    }
}

// ---------------------------------------------------------------- harness

function newRuntime() {
    const handlers = {};

    const Instance = {
        OnModifyPlayerDamage: (cb) => { handlers.damage = cb; },
    };

    const Console = {
        Log: (msg) => { logs.push(msg); },
        RegisterCheatCommand: () => { },
    };

    const factory = new Function(
        "Instance",
        "Console",
        source + "\nreturn { weaponSetup, weaponRegisterEffect, weaponUnregisterEffect, weaponOnDamageEvent, weaponStatus, weaponRunEffects, weaponStats, weaponEffects, weaponListEffects };"
    );

    const api = factory(Instance, Console);
    api.handlers = handlers;
    return api;
}

// A minimal damage event. weaponMakeContext only reads weapon.GetData().GetName().
function makeEvent(damage, weaponName) {
    damage = (damage === undefined) ? 10 : damage;
    return {
        damage: damage,
        hitGroup: 3,
        player: { id: "victim" },
        inflictor: { id: "shooter" },
        weapon: {
            GetData: () => ({ GetName: () => weaponName }),
        },
    };
}

function runEvent(api, damage, weaponName) {
    return api.handlers.damage(makeEvent(damage, weaponName || "weapon_ak47"));
}

// ---------------------------------------------------------------- W7-01

{
    const api = newRuntime();
    api.weaponSetup({ enabled: true, debug: false });

    api.weaponRegisterEffect("dup", { apply: () => ({ damage: 10 }) });
    api.weaponRegisterEffect("dup", { apply: () => ({ damage: 30 }) });

    const result = runEvent(api);
    check(
        "W7-01 same name, later registration wins",
        result && result.damage === 30,
        JSON.stringify(result)
    );
    check(
        "W7-01 only one effect remains",
        api.weaponListEffects().filter((n) => n === "dup").length === 1
    );
}

// ---------------------------------------------------------------- W7-02

{
    const api = newRuntime();
    api.weaponSetup({ enabled: true, debug: false });

    let bRuns = 0;

    // A registers B while the event is being processed.
    api.weaponRegisterEffect("A", {
        priority: 100,
        apply: () => {
            api.weaponRegisterEffect("B", {
                priority: 50,
                apply: () => {
                    bRuns++;
                    return { damage: 99 };
                },
            });
            return { damage: 20 };
        },
    });

    const first = runEvent(api);
    check(
        "W7-02 first event: new effect is not executed",
        bRuns === 0,
        "bRuns=" + bRuns
    );
    check(
        "W7-02 first event: existing effect still ran",
        first && first.damage === 20,
        JSON.stringify(first)
    );

    const second = runEvent(api);
    check(
        "W7-02 second event: new effect runs",
        bRuns === 1,
        "bRuns=" + bRuns
    );
    check(
        "W7-02 second event: chain result includes B",
        second && second.damage === 99,
        JSON.stringify(second)
    );
}

// ---------------------------------------------------------------- W7-03

{
    const api = newRuntime();
    api.weaponSetup({ enabled: true, debug: false });

    api.weaponRegisterEffect("noop_undefined", { apply: () => undefined });
    api.weaponRegisterEffect("noop_empty", { apply: () => ({}) });
    api.weaponRegisterEffect("bad_negative", { apply: () => ({ damage: -1 }) });
    api.weaponRegisterEffect("bad_nan", { apply: () => ({ damage: NaN }) });
    api.weaponRegisterEffect("bad_string", { apply: () => ({ damage: "50" }) });
    api.weaponRegisterEffect("throws", { apply: () => { throw new Error("intentional"); } });

    const result = runEvent(api);
    check(
        "W7-03 undefined / {} / bad values / throw leave damage unchanged",
        result === undefined,
        JSON.stringify(result)
    );
    check(
        "W7-03 errors were counted",
        api.weaponStats.errors === 4,
        "errors=" + api.weaponStats.errors
    );
}

// ---------------------------------------------------------------- ordering

{
    const api = newRuntime();
    api.weaponSetup({ enabled: true, debug: false });

    api.weaponRegisterEffect("first", { priority: 200, apply: (e, c) => ({ damage: c.damage * 2 }) });
    api.weaponRegisterEffect("second", { priority: 100, apply: (e, c) => ({ damage: c.damage + 5 }) });

    const result = runEvent(api, 10);
    check(
        "priority: descending, later effect sees the flowing value",
        result && result.damage === 25,
        JSON.stringify(result)
    );
}

// ---------------------------------------------------------------- report

console.log("");
console.log("passed " + passed + ", failed " + failed);
if (failed > 0) process.exit(1);
