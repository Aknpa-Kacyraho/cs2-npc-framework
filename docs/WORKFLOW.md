# 工作流程

从改一行代码到重新上架工坊。每一步写清楚**命令、通过标准、失败时看什么、能不能跳过**。

这是操作手册，不是教程。遇到问题时直接查对应阶段。

## 先记住这条链

```text
build.js 成功            ≠ 示例构建成功
示例构建成功              ≠ 架构约束通过
架构检查通过              ≠ 游戏内功能通过
GitHub Release 成功      ≠ Workshop 上传包正确
Workshop 包正确          ≠ 真人验收通过
```

每一层都要单独确认。

---

## 阶段 0：构建前

**做什么**：确认工作区和依赖状态。

```powershell
cd D:\Works\CS2\cs2-npc-framework
git status --short          # 有没有未提交的改动
git log --oneline -3        # 现在在哪个提交上
node --version              # 需要 Node（无版本要求，能跑脚本即可）
```

**通过标准**：

- `git status` 干净，或者你清楚每个未提交文件的来源
- 当前分支没有中途的 merge/rebase

**失败定位**：

| 现象 | 原因 | 处理 |
|---|---|---|
| 大量未跟踪文件 | 上一次构建产物残留 | 检查 `.gitignore` 是否覆盖，不要 `git add .` |
| 分支处于 merge 状态 | 上次冲突没解决 | 先解决冲突，再继续 |

**能否跳过**：不能。跳过这一步最常见的后果是把别人的改动一起提交。

---

## 阶段 1：构建模块

**做什么**：把 `src/` 拼成三个单文件产物。

```powershell
node scripts/build.js                 # 三个都构建
node scripts/build.js npc             # 只构建一个
```

**通过标准**：

```text
ok      dist\npc_core.vjs
files   14
src     ... bytes
out     ... bytes

ok      dist\weapon_core.vjs
ok      dist\hud_core.vjs
```

三步检查在构建里自动跑：

- 产物里没有 `import` / `export`
- 产物里没有 `Instance.GetTime()`
- 产物里没有其他模块的符号（`npc_core` 出现 `weaponRegisterEffect` 会失败）
- 产物能被 JS 解析器解析（语法错误会在这里暴露）

**失败定位**：

| 报错 | 原因 |
|---|---|
| `output still contains import` | 源文件里有 `import`，构建脚本只剥离顶层 import |
| `output contains another module` | 某个模块的源文件误引用了别的模块 |
| `syntax error in output` | 源文件语法错误，常见是中文注释吞掉下一行 |
| `missing <fn>` | 模块缺少必需函数（比如删掉了 `npcOnTick`） |

**能否跳过**：不能。跳过构建直接用旧产物，等于在测旧代码。

---

## 阶段 2：构建示例

**做什么**：把 Core + 示例代码拼成可运行的 addon。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File examples\basic_npc\build.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File examples\combined-demo\build.ps1
# 每个示例目录都有自己的 build.ps1
```

**前置条件**：

- `dist/*.vjs` 存在（阶段 1）
- CS2 安装路径下的 `resourcecompiler.exe` 可用
- **必须 Online gameinfo**（编译 vmap 时 WithBots 会报 `customnavsystem001`）

**通过标准**：

```text
ok      ...\examples\<name>\addon
bytes   ...
  addoninfo.txt
  gameinfo.gi
  cfg\...
  maps\...vpk
  scripts\vscripts\build\...vjs_c
```

**失败定位**：

| 报错 | 原因 |
|---|---|
| `script compile failed` | 拼接后的 JS 有语法错误，或 resourcecompiler 路径不对 |
| `panorama compile failed` | `.vxml` 语法错误，或源文件不是 `.vxml` |
| `vmap compile failed: 1` | gameinfo 是 WithBots，或 vmap 引用的资源缺失 |
| `missing: ...` | 示例依赖的 dist 文件没构建 |

**能否跳过**：不能。示例是「用户实际拿到的东西」，跳过等于没测真实产物。

---

## 阶段 3：架构检查

**做什么**：确认示例只包含它声明的模块，且没有误用 `SetThink`。

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\check-examples.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts\check-architecture.ps1
```

**通过标准**：

```text
ok      basic_npc      npc_bootstrap.vjs  (45 KB)
ok      combined-demo  arena.vjs          (80 KB)

examples checked: N, errors: 0, warnings: 0
```

`check-architecture` 另外检查：

- 模块产物里不能出现其他模块的符号
- 示例产物只包含它声明的模块
- 打包了 `npc_core` 的 Mod 源码不能调 `Instance.SetThink`
- 模块体积在合理范围

**失败定位**：

| 报错 | 原因 |
|---|---|
| `vmap references X but addon lacks X_c` | 产物名和 vmap 的 `cs_script` 不一致 |
| `artefact contains undeclared module` | build.ps1 多拼了一个 Core |
| `calls Instance.SetThink while bundling npc_core` | Mod 层用了 `SetThink`，应该用 `npcOnTick` |

**能否跳过**：不能。这两个检查就是为「构建成功但游戏里没加载」准备的。

**历史教训**：`basic_npc` 曾经产物叫 `npcbasic.vjs_c`，vmap 指向 `npc_bootstrap.vjs`，
构建、打包、文档全过，游戏里什么都没跑。

---

## 阶段 4：文档

**做什么**：把这一轮的实际验证写进文档。

| 改了什么 | 更新哪里 |
|---|---|
| 新功能 / 修复 | `docs/VERIFIED.md` 加一节，写日志和判断 |
| 新证据 | `docs/EVIDENCE_INDEX.md` 加 EV 编号、状态、限制 |
| 模块边界变了 | `docs/MODULE_CONTRACT.md` |
| 验收通过/失败 | `docs/PLAYER_ACCEPTANCE.md` 的记录块 |
| 下一版内容 | `CHANGELOG.md` |

**通过标准**：

- 每条结论都有对应的证据位置
- 没验证的写 `UNVERIFIED`，不要写成「未发现问题」
- 版本号一致（README / CHANGELOG / tag）

**能否跳过**：不能跳过 `EVIDENCE_INDEX` 的更新。跳过它，下次发布就不知道哪些能信。

---

## 阶段 5：提交

**做什么**：提交前检查 diff。

```powershell
git status --short
git diff --stat
git diff -- <关键文件>       # 看具体改动
```

**通过标准**：

- diff 里没有意外文件（构建产物、临时脚本、截图）
- 版本号与 `CHANGELOG` 一致
- 提交消息说明了「为什么」，不只是「改了什么」

**失败定位**：

| 现象 | 处理 |
|---|---|
| `dist/*.vjs` 变了但源码没变 | 构建时用了不同输入，检查 `git diff src/` |
| 出现 `examples/*/addon/` | `.gitignore` 没覆盖，补上 |
| 出现 `_workshop_analysis` 下的临时截图 | 不要提交，这些是工作区文件 |

**能否跳过**：不能。

```powershell
git add -A
git -c user.name="..." -c user.email="..." commit -F <message-file>
```

**注意**：提交消息里的双引号会被 PowerShell 吃掉，用 `-F` 文件。

---

## 阶段 6：Release

**做什么**：打 tag、写 release。

```powershell
git tag -a v1.5.1 -m "..."
git push origin v1.5.1
```

**通过标准**：

- tag 指向包含 `CHANGELOG` 条目的提交
- Release 是 prerelease（实验版）
- Release 说明里的「未验证」与 `EVIDENCE_INDEX` 一致

**失败定位**：

| 现象 | 原因 |
|---|---|
| `github.com:443` reset | 网络问题，用 Git Data API + token |
| tag 已存在 | 先 `git tag -d` 本地删除，远端需要单独删 |

**能否跳过**：如果只是本地测试，可以不打 tag。但**发布到工坊必须打**。

---

## 阶段 7：Workshop 上传

**做什么**：打包 → 校验 → 上传。

```powershell
# 1. 同步最新 addon 到 game 侧
Remove-Item "$Cs2\game\csgo_addons\framework_arena" -Recurse -Force
Copy-Item "examples\combined-demo\addon" "$Cs2\game\csgo_addons\framework_arena" -Recurse

# 2. 生成 manifest 并记录
powershell -File scripts\addon-manifest.ps1 -AddonDir "$Cs2\game\csgo_addons\framework_arena" -OutFile "$env:TEMP\before.json"

# 3. 上传
& $exe upload --addon framework_arena --id 3849531279 --visibility friendsonly --title "..." --description_file ...

# 4. 上传后再生成一次，确认一致
powershell -File scripts\addon-manifest.ps1 -AddonDir ... -OutFile "$env:TEMP\after.json"
powershell -File scripts\addon-manifest.ps1 -Compare "$env:TEMP\before.json" "$env:TEMP\after.json"
```

**通过标准**：

- `manifests match (N files)`
- 工坊页面的「更新于」时间是刚才
- 标题、描述、可见性符合预期

**失败定位**：

| 现象 | 原因 |
|---|---|
| `SubmitItemUpdate failed: NotLoggedOn` | Steam 没登录 |
| `SubmitItemUpdate failed: Fail` | Steam 限流，等 15 秒重试 |
| manifest 不一致 | 构建产物和上传目录不是同一份（**曾经发生过**） |
| 工坊包缺文件 | `gameinfo.gi` 的 `VpkDirectories` 没 include 对应目录 |

**能否跳过**：不能比对 manifest。这是唯一能发现「传了旧包」的环节。

---

## 阶段 8：真人验收

**做什么**：按 `docs/PLAYER_ACCEPTANCE.md` 执行三条验收。

| 项 | 需要什么 | 记录 |
|---|---|---|
| CD-03-B | 真人用 AK 击杀 NPC | 日志 + 截图 + 判定 |
| Weapon+HUD | 玩家实际受伤 | 日志 + 截图 + 判定 |
| MP-01~05 | 两个客户端 | 五项逐一记录 |

**通过标准**：全部 `PASS`，没有 `NOT TESTED`、`FAIL`、`BLOCKED`。

**失败定位**：

| 现象 | 先查 |
|---|---|
| 打中 NPC 没有 `hit` 日志 | 打的是 BOT 不是 NPC；或者 `bulletDamage` 为 0 |
| 有 `hit` 但血不掉 | `npcDamage` 的 `amount` 传错 |
| NPC 看不到 | 日志里的 `place slot` 坐标与玩家位置对比 |
| 菜单点不到 | `capture=true`？点击坐标在按钮上？ |
| 两人开菜单互相影响 | 全局 class 冲突（已知限制） |

**能否跳过**：**不能**。门 1 的硬性条件。

---

## 阶段 9：重新上架

**前置条件**：门 1 = PASS。

```powershell
# 每个 item 改成 friendsonly
& $exe edit --id <id> --visibility friendsonly
```

**通过标准**：

- 7 个 item 都是 `Friends Only`
- 至少重新订阅一次，确认能进
- 描述里的协议、版本、限制与当前一致

---

## 三层校验速查

| 层 | 工具 | 能发现 | 不能发现 |
|---|---|---|---|
| 构建 | `build.js` | 语法、跨模块引用、缺失函数 | 运行时行为 |
| 示例 | `check-examples.ps1` | vmap 引用、产物存在、打包 | 游戏是否加载 |
| 架构 | `check-architecture.ps1` | 模块边界、SetThink 误用 | 运行时行为 |
| 发布 | `addon-manifest.ps1` | 构建产物 ≠ 上传包 | 包内容是否正确 |
| 实机 | 人工 | 一切运行时问题 | — |

**没有任何一层能替代另一层。**
