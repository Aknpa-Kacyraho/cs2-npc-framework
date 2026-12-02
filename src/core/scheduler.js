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

    npcArmThink(npcConfig.tickInterval);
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
