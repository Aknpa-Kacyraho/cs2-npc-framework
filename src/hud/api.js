// hud/api.js — 对外的 HUD 写入接口
//
// 只做三件事：改文本、改 class（含显隐）、转发点击。
// 不规定布局长什么样，也不规定什么时候更新。

// 写一段文本。
//
//   hudText("main", "line1", "players: 4");
//
// 布局里对应 <Label id="hud_line1" text="{s:line1}" />，
// 变量名就是 fields 里的键（这里 line1），必须和 {s:...} 一致。
function hudText(layoutName, field, value) {
    if (!hudConfig.enabled) return false;

    const layout = hudLayouts[layoutName];
    if (!layout) {
        hudLog("text: unknown layout '" + layoutName + "'");
        return false;
    }

    const text = value === undefined || value === null ? "" : String(value);
    if (layout.textCache[field] === text) return true;

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    const labelId = hudFieldId(layout, field);
    try {
        entity.SetDialogVariableString(labelId, field, text);
        layout.textCache[field] = text;
        return true;
    } catch (e) {
        hudLog("text " + layoutName + "." + field + " failed: " + String(e));
        return false;
    }
}

// 批量写多个字段，减少调用点噪音。
//
//   hudTexts("main", { line1: "players: 4", line2: "t=42s" });
function hudTexts(layoutName, values) {
    if (!values || typeof values !== "object") return false;
    let ok = true;
    for (const key of Object.keys(values)) {
        if (!hudText(layoutName, key, values[key])) ok = false;
    }
    return ok;
}

// 加/去一个 class。
function hudClass(layoutName, panel, className, on) {
    if (!hudConfig.enabled) return false;

    const layout = hudLayouts[layoutName];
    if (!layout) {
        hudLog("class: unknown layout '" + layoutName + "'");
        return false;
    }
    if (typeof className !== "string" || className.length === 0) return false;

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    const panelId = hudPanelId(layout, panel);
    const key = panelId + "\u0000" + className;
    const wanted = !!on;
    if (layout.classCache[key] === wanted) return true;

    try {
        entity.SetHasClass(panelId, className, wanted);
        layout.classCache[key] = wanted;
        return true;
    } catch (e) {
        hudLog("class " + layoutName + "." + panel + " failed: " + String(e));
        return false;
    }
}

// 显隐。默认用布局注册时的 hiddenClass（默认 "Hidden"）。
// CSS 里写 .Hidden { opacity: 0; } —— 不要用 display: none，Panorama 会丢弃。
function hudVisible(layoutName, panel, visible) {
    const layout = hudLayouts[layoutName];
    if (!layout) {
        hudLog("visible: unknown layout '" + layoutName + "'");
        return false;
    }
    return hudClass(layoutName, panel, layout.hiddenClass, !visible);
}

// 点击回调。
//
//   hudOnClick((e) => { Console.Log("button " + e.buttonId); });
//
// 注意：Button 要能点，布局必须用 SetInputCaptureEnabled 打开输入捕获，
// 这个开关是 per-player 的，所以模块不自动开，交给调用方决定。
function hudOnClick(handler) {
    if (typeof handler !== "function") {
        hudLog("onClick: expected a function");
        return false;
    }
    hudClickHandlers.push(handler);

    if (!hudClickHooked) {
        // 事件只能注册一次（实测多回调只跑第一个），所以由模块统一转发。
        Instance.OnCustomHudClicked((event) => {
            if (!event) return;
            for (const fn of hudClickHandlers) {
                try {
                    fn(event);
                } catch (e) {
                    hudLog("click handler threw: " + String(e));
                }
            }
        });
        hudClickHooked = true;
    }

    return true;
}

// 打开/关闭某个玩家的鼠标输入捕获（可交互 UI 用）。
function hudInputCapture(layoutName, playerSlot, enabled) {
    const layout = hudLayouts[layoutName];
    if (!layout) return false;

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    try {
        entity.SetInputCaptureEnabled(playerSlot, !!enabled);
        return true;
    } catch (e) {
        hudLog("inputCapture " + layoutName + " failed: " + String(e));
        return false;
    }
}

// 配置。目前只有 enabled / debug / hiddenClass。
function hudSetup(options) {
    if (!options || typeof options !== "object") return hudConfig;

    if (typeof options.enabled === "boolean") hudConfig.enabled = options.enabled;
    if (typeof options.debug === "boolean") hudConfig.debug = options.debug;
    if (typeof options.hiddenClass === "string" && options.hiddenClass.length > 0) {
        hudConfig.hiddenClass = options.hiddenClass;
    }
    return hudConfig;
}

function hudGetApiVersion() {
    return HUD_API_VERSION;
}

// 调试命令用的摘要，不依赖 sv_cheats。
function hudStatusText() {
    const names = hudLayoutNames();
    if (names.length === 0) return "no layouts registered";

    const parts = [];
    for (const name of names) {
        const layout = hudLayouts[name];
        const attached = layout.entity && layout.entity.IsValid() ? "attached" : "detached";
        parts.push(name + "(" + layout.entityName + "," + attached + ")");
    }
    return parts.join(" ");
}

// 控制台命令（需要 sv_cheats 1，和 npc / weapon 的调试命令一致）
function hudInstall() {
    if (hudInstalled) return;
    hudInstalled = true;
    hudLog("installed (api " + HUD_API_VERSION + ")");
}
