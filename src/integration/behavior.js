// integration/behavior.js — 行为注册表
//
// 框架只提供机制，不规定玩法。默认的「发现即追、进入范围就打」只是一个
// 注册进来的示例行为（"aggressive"），使用者可以整替换掉。
//
// 用法：
//
//   npcRegisterBehavior("guard", (agent, ctx) => {
//       // ctx 是框架提供的工具，见 docs/BEHAVIOR.md
//       const target = ctx.findNearestTarget(agent, 800);
//       if (!target) { ctx.idle(agent); return; }
//       if (ctx.distanceTo(agent, target) > 300) { ctx.moveTo(agent, target); return; }
//       ctx.attack(agent, target);
//   });
//
//   npcSetup({ slotsConfig: { 0: { behavior: "guard" } } });
//
// 行为函数每 tick 调用一次（默认 0.25 秒），必须快速返回：
// 不要在里面循环、等待或注册回调。

const npcBehaviors = {};

function npcRegisterBehavior(name, think) {
    if (typeof name !== "string" || name.length === 0) {
        npcLog("registerBehavior: bad name");
        return false;
    }
    if (typeof think !== "function") {
        npcLog("registerBehavior: " + name + " is not a function");
        return false;
    }
    npcBehaviors[name] = think;
    npcLog("behavior registered: " + name);
    return true;
}

function npcGetBehavior(name) {
    return npcBehaviors[name] || null;
}

function npcListBehaviors() {
    return Object.keys(npcBehaviors);
}
