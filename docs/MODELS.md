# CS2 人形模型路径（已核对 pak01 内的实际文件）

NPC 要看起来像人，就得用 CS2 自带的人形模型。**路径写错不会有明显报错**，`prop_dynamic`
会静默失败（看起来像 NPC 不存在），所以先把路径查准。

下面这些路径都是从 `game/csgo/pak01_dir.vpk` 里实际列出来的（145,191 个文件条目），
用 `scripts/vpk_list.py` 可复现：

```powershell
python scripts\vpk_list.py "<cs2>\game\csgo\pak01_dir.vpk" "characters/models/ctm_st6/"
```

## 结论：人形模型在 `characters/models/<组>/<文件名>.vmdl`

不是 `models/player/...`。`models/player/` 下面只有 `contactshadow/*.vmdl_c` 两个文件，
用旧路径会加载失败。

> 实测踩坑：`models/player/custom_player/legacy/ctm_st6_varianta.vmdl` 这个路径**不存在**。
> 它被写进 vmap 后 `resourcecompiler` 不报错、游戏也不崩，但 NPC 不会出现。

## CT 侧

```text
characters/models/ctm_diver/ctm_diver_varianta.vmdl
characters/models/ctm_diver/ctm_diver_variantb.vmdl
characters/models/ctm_diver/ctm_diver_variantc.vmdl

characters/models/ctm_fbi/ctm_fbi.vmdl
characters/models/ctm_fbi/ctm_fbi_varianta.vmdl   ... varianth

characters/models/ctm_gendarmerie/ctm_gendarmerie_varianta.vmdl  ... variante

characters/models/ctm_heavy/ctm_heavy.vmdl

characters/models/ctm_sas/ctm_sas.vmdl
characters/models/ctm_sas/ctm_sas_variantf.vmdl
characters/models/ctm_sas/ctm_sas_variantg.vmdl

characters/models/ctm_st6/ctm_st6_variante.vmdl   (e/g/i/j/k/l/m/n，没有 a)
characters/models/ctm_swat/ctm_swat_variante.vmdl ... variantk
```

## T 侧

```text
characters/models/tm_balkan/tm_balkan_variantf.vmdl ... variantl
characters/models/tm_jumpsuit/tm_jumpsuit_varianta.vmdl ... variantc
characters/models/tm_jungle_raider/tm_jungle_raider_varianta.vmdl ... variantf2
characters/models/tm_leet/tm_leet_varianta.vmdl ... variantk
characters/models/tm_phoenix/tm_phoenix.vmdl
characters/models/tm_phoenix/tm_phoenix_varianta.vmdl ... varianti
characters/models/tm_phoenix_heavy/tm_phoenix_heavy.vmdl
characters/models/tm_professional/tm_professional_varf.vmdl ... varj
```

完整列表（1669 条 `characters/models/*`，含材质）自己跑一遍脚本就有了。

## 怎么用

1. 在 bootstrap vmap 里放 `prop_dynamic`，`model` 填上表路径，`solid 0`；
2. `targetname` 用框架约定（`npc_slot_0` ...）；
3. 重新编译 vmap（**Online gameinfo**），让模型进 map manifest；
4. VScript 里只对这个实体做 `Teleport`，**不要** `SetModel`、**不要** `SetColor`/`Glow`。

`Glow` 在人形模型上会把整个模型渲染成巨大的红色 `ERROR`（实测）。

## 换自定义模型（工坊 / GMod 移植）

`SetModel` 只能加载 map manifest 里的模型。所以别人做的 `.vmdl` 必须：

- 打进**同一个 addon** 的 VPK，并且
- 在 bootstrap vmap 里被某个 `prop_dynamic` 引用，

才会出现在客户端。光把文件放进 addon 是不够的。

**跨 addon 引用不可行**（2026-12-01 实测）：CS2 只有 `customgamemode` 一个 addon 挂载入口。
把 Aknpa_packs 的 `characters/models/airi/airi.vmdl` 写进自己的 vmap，运行时是
`Failed loading resource ... File not found`，客户端显示橙色 `ERROR` 模型。
MAM（MultiAddonManager）的 `mm_extra_addons` 能挂多个 addon，但**只在 `-dedicated` 生效**，
listen server 下不起作用。

正确做法（airi 12.8MB / 73 文件实测可行）：

1. 把模型目录复制到 `content\csgo_addons\<你的addon>\characters\models\<角色>\`；
2. `publish_rules.txt` 加 `"include" "characters"`；
3. addon 根目录放 `gameinfo.gi`，`AddonConfig.VpkDirectories` 里 `"include" "characters"`；
4. 用 **Online gameinfo** 重新 `resourcecompiler` 编译 vmap，让模型进 map manifest；
5. 上传后检查工坊 VPK 条目数应该暴涨（我们是从 4 → 77）。

`prop_dynamic` 可以正常渲染 player 模型，但**不要**对它 `SetColor`/`Glow` ——
实测会渲染成巨大的红色 `ERROR`。
