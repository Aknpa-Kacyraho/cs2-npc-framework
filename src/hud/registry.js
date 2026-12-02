// hud/registry.js — 布局注册与实体解析
//
// HUD 的入口实体是地图里的 custom_hud_layout。脚本不创建它，
// 只按名字找它；实体由地图带着，换图后重新找到。

function hudLog(msg) {
    Console.Log("[hud] " + msg);
}

function hudDebug(msg) {
    if (hudConfig.debug) hudLog(msg);
}

// 注册一个布局。
//
//   hudRegisterLayout("main", {
//       entity: "npc_hud_controller",
//       fields: { line1: "hud_line1", line2: "hud_line2" },
//       panels: { box: "hud_box" },
//   });
//
// entity 是地图里 custom_hud_layout 实体的 targetname。
// fields / panels 把逻辑名映射到布局文件里的 id，
// 这样调用方不用记 XML 里的 id，也不怕改布局。
function hudRegisterLayout(name, spec) {
    if (typeof name !== "string" || name.length === 0) {
        hudLog("registerLayout: bad name");
        return false;
    }
    if (!spec || typeof spec !== "object") {
        hudLog("registerLayout " + name + ": expected an object");
        return false;
    }
    if (typeof spec.entity !== "string" || spec.entity.length === 0) {
        hudLog("registerLayout " + name + ": entity must be a non-empty string");
        return false;
    }

    hudLayouts[name] = {
        name: name,
        entityName: spec.entity,
        fields: spec.fields || {},
        panels: spec.panels || {},
        hiddenClass: typeof spec.hiddenClass === "string" && spec.hiddenClass.length > 0
            ? spec.hiddenClass
            : hudConfig.hiddenClass,
        entity: null,
        textCache: {},
        classCache: {},
    };

    hudDebug("layout registered: " + name + " -> " + spec.entity);
    return true;
}

function hudUnregisterLayout(name) {
    if (!hudLayouts[name]) return false;
    delete hudLayouts[name];
    hudDebug("layout removed: " + name);
    return true;
}

function hudGetLayout(name) {
    return hudLayouts[name] || null;
}

function hudLayoutNames() {
    return Object.keys(hudLayouts);
}

// 找到（或重新找到）布局实体。
//
// 实体在 spawn group 加载后才存在，脚本可能先跑；也可能因为换图/重载
// 让旧句柄失效，所以每次用之前都过一遍 IsValid。
function hudResolveEntity(layout) {
    if (layout.entity && layout.entity.IsValid()) {
        return layout.entity;
    }

    layout.entity = null;
    layout.textCache = {};
    layout.classCache = {};

    const found = Instance.FindEntitiesByName(layout.entityName);
    if (!found || found.length === 0) {
        // 只警告一次：没挂到实体是常见情况（地图没放 custom_hud_layout），
        // 每次写入都刷屏反而看不到别的日志。
        if (!layout.attachWarned) {
            layout.attachWarned = true;
            hudLog("layout entity not found: " + layout.entityName +
                " (does the map contain a custom_hud_layout with that targetname?)");
        }
        return null;
    }

    const entity = found[0];
    if (!entity || !entity.IsValid()) return null;

    layout.entity = entity;
    layout.attachWarned = false;
    hudLog("layout attached: " + layout.name + " (" + layout.entityName + ")");
    return entity;
}

// 逻辑字段名 -> Label 的 id。未注册时把逻辑名当 id 用，方便最小示例。
function hudFieldId(layout, field) {
    return layout.fields[field] || field;
}

// 逻辑面板名 -> Panel 的 id。
function hudPanelId(layout, panel) {
    return layout.panels[panel] || panel;
}
