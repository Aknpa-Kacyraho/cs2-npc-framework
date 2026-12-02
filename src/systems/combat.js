// systems/combat.js — 攻击与受击
//
// 拼接顺序：第 7 个。依赖 util.js / lifecycle.js。
//
// 伤害语义（评审 P0）：
//   攻击：Entity.TakeDamage 走游戏正常流程，护甲/出生保护/死亡判定都在，返回实际伤害。
//   受击：Instance.OnBulletImpact 只告诉"哪颗子弹碰到了哪个实体"，拿不到武器伤害、
//         爆头倍率、穿透。所以这里用固定 bulletDamage，是明确的简化模型。
//         要真实伤害必须接 CounterStrikeSharp，见 docs/DAMAGE.md。

function npcAttack(agent, target, now) {
    if (!npcConfig.attackEnabled) return;
    if (now - agent.lastAttack < agent.stats.attackCooldown) return;
    agent.lastAttack = now;

    let dealt = 0;
    let hp = -1;

    try {
        dealt = target.TakeDamage({ damage: agent.stats.attackDamage });
        hp = target.GetHealth();
    } catch (e) {
        npcLog("attack error slot " + agent.slot + " " + String(e));
        return;
    }

    npcStats.attacks++;
    npcStats.damage += dealt;

    let alive = true;
    try {
        alive = target.IsAlive();
    } catch (e) {
        alive = true;
    }
    if (!alive) npcStats.kills++;

    if (npcAttackLogBudget > 0) {
        npcAttackLogBudget--;
        npcLog("attack slot " + agent.slot + " dmg " + dealt + " hp " + hp);
    }
}

function npcOnBulletImpactEvent(event) {
    if (!event || !event.hitEntity) return;
    const a = npcAgentByName(npcSafeName(event.hitEntity));
    if (!a) return;
    npcDamage(a, npcConfig.bulletDamage, "bullet");
}
