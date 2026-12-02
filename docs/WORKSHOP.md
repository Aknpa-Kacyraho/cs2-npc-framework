# 工坊发布

「一张地图一个 item」。Source 2 Wiki 的机制是：工坊菜单选中 item 后，
游戏读取该 item `addoninfo.txt` 的 `maps` 键，转成
`map <map> customgamemode=<id> nomapvalidation=true` 启动。

所以一个 item 只能默认落到一张地图。想覆盖多张，就发多个 item，内容相同、只改 `maps`。

## 当前已发布

| 地图 | Item ID | 可见性 |
|---|---|---|
| `de_dust2` | `3848979195` | Friends Only |
| `de_mirage` | `3849482808` | Friends Only |
| `de_inferno` | `3849482920` | Friends Only |
| `cs_office` | `3849482944` | Friends Only |
| `cs_italy` | `3849482966` | Friends Only |

每个 item 12.88 MB（模型 12.8 MB + 脚本和地图），内容完全相同。

## 发一张新地图

1. 复制 addon 目录（content 和 game 两侧）：

```powershell
$cs2 = "D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive"
Copy-Item "$cs2\content\csgo_addons\dynamic_bomb" "$cs2\content\csgo_addons\dynamic_bomb_<name>" -Recurse
Copy-Item "$cs2\game\csgo_addons\dynamic_bomb"    "$cs2\game\csgo_addons\dynamic_bomb_<name>" -Recurse
```

2. 改 `content\csgo_addons\dynamic_bomb_<name>\addoninfo.txt`：

```text
maps = [ "de_<map>" ]
```

3. 确认 `cfg/maps/de_<map>.cfg` 存在（5 张图已有，新图要自己加）

4. 上传为新 item：

```powershell
& $exe upload --addon dynamic_bomb_<name> `
    --title "CS2 NPC Framework - <Name>" `
    --description_file <描述文件> `
    --visibility friendsonly --tags 'Custom'
```

## 注意

- **每个 item 都带完整内容**，CS2 不支持跨 item 引用资源。想减小体积就把模型换成
  CS2 自带的（`characters/models/ctm_heavy/ctm_heavy.vmdl`，addon 只有 50KB）。
- 上传新 item 必须给 `--title`，否则 CLI 报 `A new item needs --title`。
- 改已有 item 的标题用 `edit -i <id> -t "<title>"`。
- 缩略图 512×512 PNG，用 `edit -i <id> -th <path>`。
- 描述里必须写清楚：这不是全局插件、需要 listen server、NPC 只在加载这个 addon 时存在。

## 发布前检查

```powershell
# 1. 构建产物和版本一致
node scripts/build.js
Get-Content dist/npc_core.vjs -TotalCount 1

# 2. 示例 addon 完整
powershell -File examples/basic_npc/build.ps1

# 3. 打包检查
powershell -File scripts/package.ps1
```

第三条会检查 5 个必需文件、cfg 无 BOM、cfg 含 `spawn_group_load`、
addon gameinfo 含 `characters`。
## 发布前检查清单

```powershell
node scripts/build.js
powershell -File scripts/check-examples.ps1
```

`check-examples.ps1` 会检查每个示例的 vmap 引用、编译产物和打包结果。
**它通过不代表游戏里能跑**，只说明三个文件层面的东西对得上。

每个 item 必须确认：

- `addoninfo.txt` 有 `maps = [ "<map>" ]`（空的 `{}` 会让工坊菜单找不到地图）
- `cfg/maps/<map>.cfg` 有 `spawn_group_load`
- `cfg/gamemode_custom_server.cfg` **不要**再写 `spawn_group_load`（会双加载）
- 发布后启动一次，日志里能看到脚本自己的前缀（`[npc]` / `[arena]` / `[hud]`）