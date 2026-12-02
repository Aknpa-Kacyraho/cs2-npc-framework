// Module fault injection tests (CD-08-A / CD-08-B / CD-08-C).
//
//   node tests/module_faults/test.js
//
// Proves that each module reports its own failure clearly and does not depend on
// the others. No game, no addon: the runtime is mocked.

const fs = require("fs");
const path = require("path");

const ROOT = path.resolve(__dirname, "..", "..");
const logs = [];

let passed = 0;
let failed = 0;

function check(name, condition, detail) {
    if (condition) {
        passed++;
        console.log("ok   " + name);
    } else {
        failed++;
        console.log("FAIL " + name + (detail ? "  (" + detail + ")" : ""));
    }
}

function load(rel, exportNames) {
    const file = path.join(ROOT, "dist", rel);
    if (!fs.existsSync(file)) {
        console.error("missing " + file + " - run: node scripts/build.js");
        process.exit(1);
    }
    const source = fs.readFileSync(file, "utf8");

    const Instance = {
        FindEntitiesByName: () => [],
        FindEntitiesByClass: () => [],
        OnBulletImpact: () => { },
        OnCustomHudClicked: () => { },
        OnPlayerChat: () => { },
        OnRoundEnd: () => { },
        OnPlayerDisconnect: () => { },
        OnScriptReload: () => { },
        OnActivate: () => { },
        GetGameTime: () => 0,
        SetThink: () => { },
        SetNextThink: () => { },
        ServerCommand: () => { },
        ClientCommand: () => { },
        RegisterCheatCommand: () => { },
    };

    const Console = {
        Log: (msg) => { logs.push(msg); },
        RegisterCheatCommand: () => { },
    };

    const factory = new Function("Instance", "Console", source + "\nreturn { " + exportNames.join(", ") + " };");
    return factory(Instance, Console);
}

function sinceLastMark() {
    return logs.splice(0, logs.length);
}

// ---------------------------------------------------------------- CD-08-A

{
    const npc = load("npc_core.vjs", [
        "npcBootstrap", "npcGetApiVersion", "npcRequireApi", "npcSetup",
    ]);

    logs.length = 0;
    const boot = npc.npcBootstrap({ names: ["nope_a", "nope_b"] });

    check("CD-08-A missing entities are reported, not thrown", boot.valid === false);
    check(
        "CD-08-A errors name the missing entities",
        boot.errors.length === 2 &&
        boot.errors[0] === "missing:nope_a" &&
        boot.errors[1] === "missing:nope_b",
        JSON.stringify(boot.errors)
    );
    check("CD-08-A no slots were bound", boot.slots.length === 0);

    check("CD-08-A API version check does not throw", npc.npcRequireApi(1) === true);
    check("CD-08-A future API is rejected, not thrown", npc.npcRequireApi(99) === false);
}

// ---------------------------------------------------------------- CD-08-B

{
    const weapon = load("weapon_core.vjs", [
        "weaponRegisterEffect", "weaponUnregisterEffect", "weaponListEffects",
        "weaponGetApiVersion", "weaponRequireApi",
    ]);

    logs.length = 0;
    check("CD-08-B effect without apply is rejected", weapon.weaponRegisterEffect("bad", {}) === false);
    check("CD-08-B effect with non-function apply is rejected",
        weapon.weaponRegisterEffect("bad2", { apply: "nope" }) === false);
    check("CD-08-B empty effect name is rejected", weapon.weaponRegisterEffect("", { apply: () => { } }) === false);
    check("CD-08-B nothing was registered", weapon.weaponListEffects().length === 0);

    const rejected = sinceLastMark();
    check(
        "CD-08-B rejection is logged with the module prefix",
        rejected.some((l) => l.indexOf("[weapon]") === 0),
        JSON.stringify(rejected)
    );
}

// ---------------------------------------------------------------- CD-08-C

{
    const hud = load("hud_core.vjs", [
        "hudRegisterLayout", "hudText", "hudVisible", "hudGetApiVersion", "hudRequireApi",
    ]);

    logs.length = 0;
    check("CD-08-C layout registration accepts a name", hud.hudRegisterLayout("bad", { entity: "missing_entity" }) === true);
    check("CD-08-C layout with no entity field is rejected", hud.hudRegisterLayout("bad2", {}) === false);

    check("CD-08-C writing to a missing entity returns false", hud.hudText("bad", "line1", "x") === false);
    check("CD-08-C second write also returns false, no throw", hud.hudText("bad", "line1", "y") === false);

    const warnings = sinceLastMark();
    const attachWarnings = warnings.filter((l) => l.indexOf("layout entity not found") >= 0);

    check(
        "CD-08-C missing layout is reported once, not every write",
        attachWarnings.length === 1,
        "warnings=" + attachWarnings.length
    );
    check(
        "CD-08-C warning names the entity",
        attachWarnings.length === 1 && attachWarnings[0].indexOf("missing_entity") >= 0,
        JSON.stringify(attachWarnings)
    );
}

// ---------------------------------------------------------------- CD-08-D

{
    // A weapon failure must not stop the NPC module from working, and vice versa.
    const npc = load("npc_core.vjs", ["npcBootstrap", "npcGetApiVersion"]);
    const weapon = load("weapon_core.vjs", ["weaponRegisterEffect", "weaponGetApiVersion"]);
    const hud = load("hud_core.vjs", ["hudRegisterLayout", "hudGetApiVersion"]);

    check("CD-08-D all three API versions readable", npc.npcGetApiVersion() === 1 &&
        weapon.weaponGetApiVersion() === 1 && hud.hudGetApiVersion() === 1);

    const boot = npc.npcBootstrap({ names: ["nope"] });
    check("CD-08-D NPC failure does not throw", boot.valid === false);

    check("CD-08-D weapon still usable after NPC failure",
        weapon.weaponRegisterEffect("ok", { apply: () => ({ damage: 10 }) }) === true);

    check("CD-08-D HUD still usable after both",
        hud.hudRegisterLayout("ok", { entity: "x" }) === true);
}

// ---------------------------------------------------------------- report

console.log("");
console.log("passed " + passed + ", failed " + failed);
if (failed > 0) process.exit(1);
