// core/scheduler.js — 唯一的 tick 所有者
//
// 拼接顺序：第 10 个。依赖 util.js / ai.js。
//
// 所有权规则（评审 7.3）：
//   只有本文件调用 Instance.SetThink / SetNextThink。
//   其他系统不许自己注册 Think，否则会互相覆盖。
//
// 绝对不要用 QueueAfterThinks 自排队做循环：回调里再排会在同一 tick 继续执行，
// 跑满 1024 次/tick 预算后服务器失去响应（实测两次，60 秒内卡死）。

function npcArmThink(delay) {
    try {
        Instance.SetNextThink(Instance.GetGameTime() + delay);
    } catch (e) {
        npcLog("think arm error " + String(e));
    }
}

function npcThink() {
    const now = Instance.GetGameTime();

    let dt = npcConfig.tickInterval;
    if (npcThinkLast > 0) {
        const gap = now - npcThinkLast;
        if (gap > 0 && gap < npcConfig.tickInterval * 4) dt = gap;
    }
    npcThinkLast = now;

    try {
        npcTick(dt);
    } catch (e) {
        npcLog("tick error " + String(e));
    }

    // Mod 层的 tick 钩子。SetThink 是单回调，Mod 再注册一个会覆盖掉
    // 这个调度器，所以需要每帧更新状态的 Mod 只能挂在这里。
    try {
        npcRunExternalTicks(now);
    } catch (e) {
        npcLog("external tick error " + String(e));
    }

    npcArmThink(npcConfig.tickInterval);
}

function npcRunExternalTicks(now) {
    for (const entry of npcExternalTicks) {
        if (now < entry.next) continue;
        entry.next = now + entry.interval;
        try {
            entry.fn(now);
        } catch (e) {
            npcLog("tick hook error: " + String(e));
        }
    }
}

// 注册一个跟随 NPC 调度的 tick 回调。
//
//   npcOnTick(0.5, (now) => { hudText("main", "line1", ...); });
//
// 间隔小于 tickInterval 时按 tickInterval 走。返回值是取消函数。
function npcOnTick(interval, fn) {
    if (typeof interval === "function") {
        fn = interval;
        interval = npcConfig.tickInterval;
    }
    if (typeof fn !== "function") {
        npcLog("npcOnTick: expected a function");
        return null;
    }

    const entry = {
        fn: fn,
        interval: Math.max(npcConfig.tickInterval, interval || npcConfig.tickInterval),
        next: Instance.GetGameTime(),
    };
    npcExternalTicks.push(entry);
    npcTickRegisteredTotal++;
    npcLog("npcOnTick registered total=" + npcTickRegisteredTotal +
        " active=" + npcExternalTicks.length +
        " unregistered=" + npcTickUnregisteredTotal);

    return function () {
        const i = npcExternalTicks.indexOf(entry);
        if (i >= 0) {
            npcExternalTicks.splice(i, 1);
            npcTickUnregisteredTotal++;
            npcLog("npcOnTick unregistered total=" + npcTickRegisteredTotal +
                " active=" + npcExternalTicks.length +
                " unregistered=" + npcTickUnregisteredTotal);
        }
    };
}

function npcStartScheduler() {
    try {
        Instance.SetThink(npcThink);
        npcArmThink(npcConfig.tickInterval);
        npcLog("scheduler started (" + npcConfig.tickInterval + "s)");
    } catch (e) {
        npcLog("scheduler start error " + String(e));
    }
}

// 一次性延迟到"世界状态稳定"，只用于单次操作，绝不自排队。
function npcDeferOnce(fn) {
    Instance.QueueAfterThinks(fn);
}
