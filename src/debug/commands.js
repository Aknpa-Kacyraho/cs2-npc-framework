// debug/commands.js — cheat 命令
//
// 拼接顺序：第 11 个。依赖 util / lifecycle / registry。

function npcStatusString() {
    return (
        "sel=" + npcStats.selected +
        " mov=" + npcStats.moved +
        " blk=" + npcStats.blocked +
        " tgt=" + npcStats.targetChanged +
        " stk=" + npcStats.stuck +
        " atk=" + npcStats.attacks +
        " dmg=" + npcStats.damage +
        " kill=" + npcStats.kills +
        " dead=" + npcStats.deaths +
        " clean=" + npcStats.cleanups +
        " hit=" + npcStats.hits +
        " relink=" + npcStats.relinks
    );
}

function npcRegisterCommands() {
    Console.RegisterCheatCommand("npc_status", () => {
        Console.Log("[npc] runtime=" + npcRuntime + " " + npcStatusString());
        for (const a of npcAgents) {
            Console.Log(
                "[npc] slot " + a.slot +
                " state=" + a.state +
                " hp=" + a.hp +
                " bind=" + a.binding +
                " gen=" + a.generation
            );
        }
    });

    Console.RegisterCheatCommand("npc_kill", () => {
        for (const a of npcAgents) {
            if (!npcIsDead(a)) {
                npcKill(a, "command");
                return;
            }
        }
        Console.Log("[npc] nothing alive");
    });

    Console.RegisterCheatCommand("npc_relink", () => {
        const now = Instance.GetGameTime();
        let ok = 0;
        for (const a of npcAgents) {
            a.relinkAfter = 0; // 强制立即重试
            if (npcEnsure(a, now)) ok++;
        }
        Console.Log("[npc] relinked " + ok + "/" + npcAgents.length);
    });

    // npc_config {"speed":150,"maxHealth":200}
    // 写入 workshop 存档，下次 npcSetup 自动读回；不写就沿用默认值。
    Console.RegisterCheatCommand("npc_config", (args) => {
        const text = String(args || "").trim();
        if (text.length === 0) {
            Console.Log('[npc] usage: npc_config {"speed":150,"maxHealth":200}');
            return;
        }
        npcSaveConfig(text);
    });

    Console.RegisterCheatCommand("npc_config_clear", () => {
        try { Instance.SetSaveData(""); } catch (e) { }
        Console.Log("[npc] saved config cleared");
    });

    Console.RegisterCheatCommand("npc_reset", () => {
        npcKillAll("command_reset");
        npcOnRoundStart();
        Console.Log("[npc] reset done");
    });
}
