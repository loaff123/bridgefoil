# Bridgefoil

[Open the stencil editor · 在线工坊](https://loaff123.github.io/bridgefoil/)

Cut a solid O out of a sheet and the centre drops out. Bridgefoil finds where to leave material in a pixel stencil. The BOOK sign needs four extra squares. There are **2,704** equally cheap layouts, with very different gaps in the letters.

Try **Multiple islands** to see why the location matters. Connecting each island by its cheapest route and patching corner contacts costs 16. Planning the whole sheet costs 12 and fills 10 squares. [Measurements, proof and counterexamples](REPORT.md)

## Use it

Run `node cli.mjs` with Node 22.18+ for the example mask. No installation or network needed. To use the editor offline, run `python3 -m http.server 8000 --bind 127.0.0.1` in the source directory and visit <http://127.0.0.1:8000/>. Computation stays in the tab. Save a JSON report before refreshing.

1. Compare **Art**, **Print** and **Cut**. Use the arrows beside the layout number or type 2704 to see the last optimum.
2. Inspect an orange square. Both alternatives show the best **whole-sheet** cost and area conditional on that choice. Pick a tool to change the original drawing. Tap a cell or focus the grid, move with arrow keys and press Enter. Home and End jump within a row. Add Ctrl for the whole grid.
3. Download **Cut SVG**. The BOOK example is 156 × 54 mm including a one-cell frame. Print at 100% and check scale. Paths trace openings only. Leave the outer frame intact.

### Bring your own pattern

Paste this into **Edit JSON**, or save as `tile.json` and run `node cli.mjs tile.json`.

```json
{"pitch":5,"grid":[".2.","3#3",".9."]}
```

The middle square connects upwards for a cost of 2. The resulting mask is `[".#.",".#.","..."]`.

| Character | Starting cell | Cost to leave material |
|---|---|---|
| `#` | Fixed sheet | 0 |
| `.` | Opening | 1 |
| `2`–`9` | Important opening | Digit value |
| `!` | Locked opening | Forbidden |

Use 1–8 cells on the short side and 1–32 on the long side, in either orientation. Pitch is an integer from 1 to 20 mm. Each retained cell must reach the frame by shared edges. Diagonal checkerboards would create ambiguous cut vertices and are forbidden. Minimise the total cost, then the number of added squares. A high cost can still be paid. Use a lock for an essential detail.

```sh
node cli.mjs --example > book.json
node cli.mjs --rank 2 < book.json > plan.json
node cli.mjs --verify plan.json
node cli.mjs --svg plan.json > openings.svg
node cli.mjs --csv plan.json > cells.csv
```

Report imports and exports recompute the design using its input and rank. Only **--verify** checks all saved results against replay. A mismatch exits 1. Verification checks consistency, not authorship. Keep large counts as decimal strings when importing CSV into a spreadsheet.

## Reproduce

```sh
sh tests/run.sh
npm ci --ignore-scripts --no-audit --no-fund
BENCH=1 BROWSER=1 sh tests/run.sh
```

The first command uses Node and Python 3.10+ standard libraries. Expect one deliberate rejection. The full suite adds the locked development packages and Chromium (set CHROMIUM if outside /usr/bin/chromium). It writes reports, CSV, SVG, benchmarks and screenshots under dist/. [Saved evidence](evidence/)

**Limits.** This is a binary grid model. No automatic vector or photo import, lettering recognition, kerf compensation or strength prediction. A valid solution can be a blank sheet. One cell of attachment may be fragile. Try a small physical sample before production. Tests cover geometry and software only.

Original patterns and code under [MIT](LICENSE). The editor loads no third-party packages.

---

## 简体中文

剪掉字母 O 的笔画，里面的纸片会掉出来。Bridgefoil 为单张像素漏印模板寻找连接桥。默认 BOOK 字牌只需补 4 格，有 **2,704** 种同样最优的布局。切换序号能比较笔画缺口的位置。选“多个孤岛”可看到整体规划的作用，逐个连接再修补对角冲突的代价是 16，整体规划是 12。

### 开始使用

运行 `node cli.mjs` 查看示例，需 Node 22.18 或更高版本。离线使用编辑器可在源码目录运行 `python3 -m http.server 8000 --bind 127.0.0.1`，打开 <http://127.0.0.1:8000/> 并切换“简中”。计算在当前标签页完成，刷新前请下载 JSON。

1. 切换“原图、印迹、切线”，输入 2704 查看最后一种最优布局。
2. 查看橙色格，两种选择给出的都是约束该格之后全图最小的损失和新增格数。选择工具后点击编辑，也可用方向键移动、回车修改。Home 和 End 定位行首与行尾，加 Ctrl 定位首格和末格。
3. 导出 SVG，按 100% 比例打印并核对尺寸。BOOK 含一格宽的外框，尺寸为 156 × 54 毫米。只沿开孔线切割，保留外框。

把上方 tile.json 示例粘贴到“编辑图稿”。中间的实体格向上连接，代价为 2。短边 1–8 格，长边 1–32 格，可旋转。pitch 是 1–20 的整数毫米。# 为固定实体，. 为普通开孔，填补代价为 1，数字 2–9 指定较高代价，! 锁定开孔。所有实体格都要沿共边连到外框，不能出现只有对角两格为实体的 2 × 2 区域。先最小化总损失，再最小化填补格数。

按上方命令导出第二种方案、切线和逐格代价。导入或导出时根据输入和序号重算，只有 `--verify` 会比对整份报告。用表格软件打开 CSV 时，大整数计数列请按文本读取。

运行 `sh tests/run.sh` 离线复核，另需 Python 3.10 以上，预期会拒绝一份故意损坏的报告。按上方完整命令安装锁定的测试依赖并使用 Chromium 测试浏览器。详见[技术报告](REPORT.md)。

只处理二值网格，不识别文字或图像。极端情况下可能没有开孔。没有实测材料强度，也没有补偿切缝，单格连接可能脆弱，请先试切。原创图稿和代码采用 MIT 许可。
