// systems/animation.js — 动画
//
// 拼接顺序：第 8 个。依赖 state.js / util.js。
//
// cs_script 没有 SetAnimation 方法，动画走 Source 实体输入：
//   SetAnimationLooping / SetAnimation / SetIdleAnimationLooping
// 序列名必须和模型里真实存在的名字一致，否则引擎打印：
//   Dynamic prop <name> (model <path>): no sequence named: <seq>
// CS2 的 .vmdl_c 里序列名是哈希存储，读不出明文，只能试。

function npcPlayAnim(agent, seq, loop) {
    if (!seq) return;
    if (agent.anim === seq) return;
    if (!agent.ent || !agent.ent.IsValid()) return;

    const input = loop === false ? "SetAnimation" : "SetAnimationLooping";
    try {
        Instance.EntFireAtTarget({ target: agent.ent, input: input, value: seq });
        agent.anim = seq;
        npcDebug("anim slot " + agent.slot + " -> " + seq);
    } catch (e) {
        npcLog("anim error slot " + agent.slot + " " + String(e));
    }
}

function npcSyncAnim(agent) {
    if (agent.state === NPC_STATE.CHASE) {
        npcPlayAnim(agent, npcConfig.anim.chase, true);
    } else if (agent.state === NPC_STATE.ATTACK) {
        npcPlayAnim(agent, npcConfig.anim.attack, true);
    } else if (agent.state === NPC_STATE.IDLE) {
        npcPlayAnim(agent, npcConfig.anim.idle, true);
    }
}
