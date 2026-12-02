// hud/api.js — 对外的 HUD 写入接口
//
// 分三层，和 MODULE_CONTRACT.md 里写的一致：
//   HUD Renderer     hudText / hudTexts / hudClass          显示
//   HUD Input        hudVisible / hudOpen / hudClose        捕获与释放
//   HUD Activation   hudToggleOnChat / hudBindKeyExperimental  怎么打开

// ---------------------------------------------------------------- renderer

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

// 加/去一个 class（对所有玩家）。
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

// ---------------------------------------------------------------- input

// 显隐（所有玩家）。默认用布局注册时的 hiddenClass（默认 "Hidden"）。
// CSS 里写 .Hidden { opacity: 0; } —— 不要用 display: none，Panorama 会丢弃。
function hudVisible(layoutName, panel, visible) {
    const layout = hudLayouts[layoutName];
    if (!layout) {
        hudLog("visible: unknown layout '" + layoutName + "'");
        return false;
    }
    return hudClass(layoutName, panel, layout.hiddenClass, !visible);
}

// 单个玩家的显隐。菜单必须用这个，否则一个人开菜单所有人都看到。
function hudVisibleForPlayer(layoutName, panel, playerSlot, visible) {
    const layout = hudLayouts[layoutName];
    if (!layout) return false;

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    try {
        entity.SetHasClassForPlayer(
            playerSlot,
            hudPanelId(layout, panel),
            layout.hiddenClass,
            !visible
        );
        return true;
    } catch (e) {
        hudLog("visibleForPlayer " + layoutName + "." + panel + " failed: " + String(e));
        return false;
    }
}

// 打开某个玩家的菜单：显示面板 + 捕获鼠标 + 记录超时。
//
// 这是唯一入口。玩家是通过聊天命令、键盘还是地图触发器打开的，
// HUD 核心不关心 —— 那三种入口最后都调这个。
function hudOpen(layoutName, playerSlot, panel, options) {
    const layout = hudLayouts[layoutName];
    if (!layout) {
        hudLog("open: unknown layout '" + layoutName + "'");
        return false;
    }

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    // capture: false 用于通知类面板 —— 显示一会儿就消失，不抢鼠标。
    const capture = !options || options.capture !== false;
    const timeout = options && typeof options.timeout === "number" && options.timeout > 0
        ? options.timeout
        : (hudChatToggle && hudChatToggle.timeout
            ? hudChatToggle.timeout
            : hudConfig.openTimeout);

    const panelId = hudPanelId(layout, panel || "box");

    try {
        // 全局先放出来：per-player 的 false 覆盖在实测里不够可靠，
        // 单机/单人菜单场景全局足够；多人隔离见 MODULE_CONTRACT 的限制说明。
        entity.SetHasClass(panelId, layout.hiddenClass, false);
        entity.SetHasClassForPlayer(playerSlot, panelId, layout.hiddenClass, false);
        if (capture) entity.SetInputCaptureEnabled(playerSlot, true);
        hudLog("open " + layoutName + " slot " + playerSlot +
            " capture=" + (capture ? entity.IsInputCaptureEnabled(playerSlot) : "off") +
            " timeout=" + timeout + "s");
    } catch (e) {
        hudLog("open " + layoutName + " slot " + playerSlot + " failed: " + String(e));
        return false;
    }

    if (!hudSessions[layoutName]) hudSessions[layoutName] = {};
    hudSessions[layoutName][playerSlot] = {
        panel: panel || "box",
        capture: capture,
        until: Instance.GetGameTime() + timeout,
    };

    return true;
}

// 关闭某个玩家的菜单。所有关闭路径都走这里，保证幂等释放。
function hudClose(layoutName, playerSlot) {
    const layout = hudLayouts[layoutName];
    if (!layout) return false;

    const sessions = hudSessions[layoutName];
    const panel = sessions && sessions[playerSlot] ? sessions[playerSlot].panel : "box";

    if (sessions) delete sessions[playerSlot];

    const entity = hudResolveEntity(layout);
    if (!entity) return false;

    try {
        entity.SetInputCaptureEnabled(playerSlot, false);
        const panelId = hudPanelId(layout, panel);
        entity.SetHasClassForPlayer(playerSlot, panelId, layout.hiddenClass, true);

        // 没有别的玩家开着时才全局隐藏。
        let anyOpen = false;
        for (const other of Object.keys(sessions || {})) {
            if (Number(other) !== playerSlot) anyOpen = true;
        }
        if (!anyOpen) entity.SetHasClass(panelId, layout.hiddenClass, true);
        hudLog("close " + layoutName + " slot " + playerSlot);
        return true;
    } catch (e) {
        hudLog("close " + layoutName + " slot " + playerSlot + " failed: " + String(e));
        return false;
    }
}

// 关闭所有玩家。回合结束、换图前调用。
function hudCloseAll(layoutName) {
    const names = layoutName === undefined ? hudLayoutNames() : [layoutName];
    for (const name of names) {
        const sessions = hudSessions[name];
        if (!sessions) continue;
        for (const slot of Object.keys(sessions)) {
            hudClose(name, Number(slot));
        }
    }
}

function hudIsOpen(layoutName, playerSlot) {
    const sessions = hudSessions[layoutName];
    return !!(sessions && sessions[playerSlot]);
}

// 超时检查。调用方在自己的 think 里调，模块不抢 tick。
function hudTick() {
    const now = Instance.GetGameTime();
    for (const name of Object.keys(hudSessions)) {
        const sessions = hudSessions[name];
        for (const slot of Object.keys(sessions)) {
            if (now >= sessions[slot].until) {
                hudLog("menu timeout, closing " + name + " slot " + slot);
                hudClose(name, Number(slot));
            }
        }
    }
}

// ---------------------------------------------------------------- activation

// 用聊天命令打开/关闭菜单。
//
//   hudToggleOnChat({ command: "!framework_hud", layout: "main", timeout: 15 });
//
// 命令是精确匹配：玩家说 "!framework_hud" 才触发，"!framework_hudX" 不触发。
// 前缀带 ! 是为了不和正常聊天混淆；命名空间用来避免和地图/插件冲突。
function hudToggleOnChat(options) {
    if (!options || typeof options !== "object") return false;

    const command = options.command;
    if (typeof command !== "string" || command.length < 2) {
        hudLog("toggleOnChat: command must be a non-empty string");
        return false;
    }

    const layoutName = options.layout;
    if (!layoutName || !hudLayouts[layoutName]) {
        hudLog("toggleOnChat: unknown layout '" + layoutName + "'");
        return false;
    }

    hudChatToggle = {
        command: command,
        layout: layoutName,
        panel: options.panel || "box",
        timeout: typeof options.timeout === "number" && options.timeout > 0
            ? options.timeout
            : hudConfig.openTimeout,
    };

    if (!hudChatHooked) {
        hudChatHooked = true;
        Instance.OnPlayerChat((event) => {
            if (!hudChatToggle) return;
            hudLog("chat player=" + (event && event.player ? "slot " + event.player.GetPlayerSlot() : "none") +
                " text='" + (event ? event.text : "") + "'");
            if (!event || !event.player) return;
            if (event.text !== hudChatToggle.command) return;   // 精确匹配

            let slot = -1;
            try {
                slot = event.player.GetPlayerSlot();
            } catch (e) {
                return;
            }
            if (slot < 0) return;

            if (hudIsOpen(hudChatToggle.layout, slot)) {
                hudClose(hudChatToggle.layout, slot);
            } else {
                hudOpen(hudChatToggle.layout, slot, hudChatToggle.panel);
            }
        });
    }

    hudLog("chat toggle: '" + command + "' -> " + layoutName);
    return true;
}

// 实验性：尝试让客户端绑定按键。
//
//   hudBindKeyExperimental(slot, "h", "!framework_hud");
//
// 依赖 Instance.ClientCommand。在 listen server 的本地玩家上未验证成功，
// 远程客户端也未验证。**不要依赖它**，只用于 Experiment。
function hudBindKeyExperimental(playerSlot, key, command) {
    if (typeof key !== "string" || key.length === 0) return false;
    if (typeof command !== "string" || command.length === 0) return false;

    try {
        Instance.ClientCommand(playerSlot, 'bind ' + key + ' "say ' + command + '"');
        hudLog("experimental bind " + key + " -> " + command + " (slot " + playerSlot + ")");
        return true;
    } catch (e) {
        hudLog("experimental bind failed: " + String(e));
        return false;
    }
}

// 打开/关闭某个玩家的鼠标输入捕获（可交互 UI 用）。
// 菜单请用 hudOpen / hudClose，它们会同时处理显隐和超时。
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

// 点击回调。
//
//   hudOnClick((e) => { Console.Log("button " + e.buttonId); });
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

// ---------------------------------------------------------------- lifecycle

// 配置。目前只有 enabled / debug / hiddenClass / openTimeout。
function hudSetup(options) {
    if (!options || typeof options !== "object") return hudConfig;

    if (typeof options.enabled === "boolean") hudConfig.enabled = options.enabled;
    if (typeof options.debug === "boolean") hudConfig.debug = options.debug;
    if (typeof options.hiddenClass === "string" && options.hiddenClass.length > 0) {
        hudConfig.hiddenClass = options.hiddenClass;
    }
    if (typeof options.openTimeout === "number" && options.openTimeout > 0) {
        hudConfig.openTimeout = options.openTimeout;
    }
    return hudConfig;
}

function hudGetApiVersion() {
    return HUD_API_VERSION;
}

// 第三方 addon 应在 hudRegisterLayout 之前检查。
function hudRequireApi(minVersion) {
    if (HUD_API_VERSION < minVersion) {
        hudLog("API too old: core=" + HUD_API_VERSION + " required=" + minVersion);
        return false;
    }
    return true;
}

// 忘记某个布局的缓存并重新解析实体。
//
// 缓存命中会跳过写入，这在面板被重建后是错的：新 Panel 上没有旧值。
// 布局重挂载、addon 重载、实体换了之后调用这个。
function hudRefresh(layoutName) {
    const names = layoutName === undefined ? hudLayoutNames() : [layoutName];
    let ok = true;

    for (const name of names) {
        const layout = hudLayouts[name];
        if (!layout) {
            hudLog("refresh: unknown layout '" + name + "'");
            ok = false;
            continue;
        }
        layout.entity = null;
        layout.textCache = {};
        layout.classCache = {};
    }

    return ok;
}

// 调试摘要，不依赖 sv_cheats。
function hudStatusText() {
    const names = hudLayoutNames();
    if (names.length === 0) return "no layouts registered";

    const parts = [];
    for (const name of names) {
        const layout = hudLayouts[name];
        const attached = layout.entity && layout.entity.IsValid() ? "attached" : "detached";
        const open = hudSessions[name] ? Object.keys(hudSessions[name]).length : 0;
        parts.push(name + "(" + layout.entityName + "," + attached + ",open=" + open + ")");
    }
    return parts.join(" ");
}

// 安装：注册清理事件。
//
// 注意：cs_script 的 OnRoundEnd / OnPlayerDisconnect 也是"单回调"语义
// （和 OnModifyPlayerDamage 一样），多个模块抢同一个事件只有第一个生效。
// 需要同时用多个模块时，由 Mod 在自己的回调里转发。
function hudInstall(options) {
    if (hudInstalled) return;
    hudInstalled = true;

    // 同时加载多个模块时，OnRoundEnd / OnPlayerDisconnect 只能有一个回调。
    // 传 manageEvents: false，由 Mod 自己转发给 hudCloseAll / hudClose。
    const manageEvents = !options || options.manageEvents !== false;

    if (manageEvents) {
        Instance.OnRoundEnd(() => {
            hudCloseAll();
        });

        Instance.OnPlayerDisconnect((event) => {
            if (!event) return;
            const slot = event.playerSlot;
            for (const name of hudLayoutNames()) {
                if (hudIsOpen(name, slot)) hudClose(name, slot);
            }
        });
    }

    hudLog("installed (api " + HUD_API_VERSION + ", events=" + (manageEvents ? "managed" : "external") + ")");
}
