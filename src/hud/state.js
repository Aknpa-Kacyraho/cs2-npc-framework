// hud/state.js — HUD 模块常量与状态
//
// 拼接顺序：hud 模块独立，不引用 npc / weapon 的任何符号。
// API 版本单独计数：HUD 还在早期，不该拖累已发布的 NPC API。

const HUD_API_VERSION = 1;

const HUD_DEFAULTS = {
    // 关掉时所有写入直接短路，只留日志
    enabled: true,
    debug: false,
    // hudVisible 默认使用的 class 名；CSS 里要写 .Hidden { opacity: 0 }
    hiddenClass: "Hidden",
    // 菜单打开后多久自动关闭（秒），防止玩家以为游戏卡死
    openTimeout: 15,
};

const hudConfig = Object.assign({}, HUD_DEFAULTS);

// name -> {
//   name, entityName,
//   fields: { logical -> labelId },
//   panels: { logical -> panelId },
//   hiddenClass,
//   entity,                 // 缓存的实体，失效后自动重查
//   textCache: {},          // 避免重复写同一个值
//   classCache: {},
// }
const hudLayouts = {};

// layout -> { slot -> { until, panel } }
// 每个玩家独立记录，避免一个人开菜单影响别人。
const hudSessions = {};

// 点击回调：由 hudInstall 统一注册一次 OnCustomHudClicked 后转发。
// 实测同一事件注册多个回调只有第一个生效，所以必须自己分发。
const hudClickHandlers = [];

// 聊天命令配置：{ command, layout, panel, timeout }
let hudChatToggle = null;

let hudInstalled = false;
let hudClickHooked = false;
let hudChatHooked = false;
let hudLogBudget = 20;
