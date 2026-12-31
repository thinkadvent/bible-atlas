# 圣经历史地图集 · Godot 4

`World.tscn` 是默认的全域地图。可按时期查阅地点，也可选一段旅程逐站阅读。`Voyage.tscn` 保留马其顿四站动画。两个场景共用地点档案，查询和旅程进度也可独立接入其他 Godot 4 游戏。

## 运行

用 Godot 4 标准版（验证版本 4.8）导入 `godot/project.godot`，等待资源导入后按 **F5**。项目已包含底图、图层、JSON 和中文字体，可离线运行，不需要 Node.js 或 Python。也可在仓库根目录执行：

```sh
godot --headless --path godot --import
godot --path godot
```

### 全域地图

- 初始预览「亚伯拉罕的旅程」，尚未出发。上方可换时期，再选旅程。「全部时期」可浏览所有地点和旅程；只选时期时，右栏列出本期故事，含没有定位的故事。远古没有逐站行程，不会画出方舟航线。
- 用滚轮围绕鼠标缩放，按住左键拖动平移；也可点 `−`、`+`。「全图」显示整幅底图并保留筛选，「聚焦」适配当前旅程或时期。色区和连线是示意，不能据此推断精确疆界、路线或到访；现代岸线不代表古代地貌。
- 点地图上的圆标、地名、右栏站名或下方「查阅地点」列表，查看各时期的故事、今名、人物和停靠。标记密集时可放大或改用列表。金色为正在查阅的地点，红色为当前站；没有定位的资料不画成地图点。点「关闭档案」或按 Esc 返回。
- 点「出发」才抵达首站，用「上一站」「下一站」移动，末站可「重新出发」。编号按完整旅程排列，往返时同一标记可显示多个站号。查档、点地图空白处、平移缩放和切换预览均不改变进度。切回当前旅程会恢复原站；在另一条旅程明确出发后才替换当前进度。

### 马其顿四站

点「马其顿四站」，或单独运行 `godot --path godot res://Voyage.tscn`，从特罗亚渡海，经撒摩特喇、尼亚波利，再走陆路到腓立比。从全图进入时，左上角「返回全域地图」可回到先前的地图和进度。

点击地图空白处、「下一站」，或按空格、右方向键前进。用「上一站」或左方向键返回；按 R 或在终点继续前进可重来。动画期间忽略重复输入。每次到站都会更新地点、经纬度、故事摘要和经文出处。

点击任一站点圆标或地名打开右侧「地点档案」。例如，在特罗亚点腓立比，可读《使徒行传》16 章和 20 章的故事，切换到「人物」了解吕底亚，或在「停靠」对比保罗第二、三次旅程。内容可滚动。金色地名标示正在查阅的地点，红色标记仍是当前站。阅读时可点其他标记切换地点，点地图空白处不会移动。按 Esc 或点「返回行程」回到原站；查阅、切换和关闭均不触发 `arrived`。

使用 Godot 导出可执行文件时，选择导出全部资源（含动态加载的 `maps/relief.webp`），在「资源 → 导出非资源文件的过滤器」中加入 `*.json,*.txt`，以便随包读取两份图集数据、地图图层并保留字体许可。

## 重新导出与验证

编辑 `data/` 下的图集、书卷目录、地点说明、专题、课程、词条、书卷导读、家谱、古今地名、世界史或地图后，从仓库根目录运行：

```sh
npm ci
npm run export:godot
npm test
godot --headless --path godot --import
godot --headless --path godot --script res://smoke.gd
godot --headless --path godot --script res://world_smoke.gd
```

导出器 `scripts/export-godot.mjs` 校验数据版本、关联 ID、经纬度和 `paul-2` 的四个连续站点。站序固定为 `troas → samothrace → neapolis → philippi`。场景针对这段路线设计，改变路线时需同步检查标签偏移、曲线和测试。

`npm test` 比对源数据与导出结果，并检查家谱关系及出处、地名覆盖、现代边界坐标和世界史事件与故事的时期。Godot 测试逐人核对姓名、别名和双向亲子索引，并用独立样例验证同名、无已知关系、称谓、跨代路径、代数限制、合流与防环。测试也会检查课程、测验、词条、书卷导读等索引，并驱动实际场景的按键、地图及按钮点击，核对投影、图层、停靠索引、地点档案的切换与关闭、到站事件、地名、经文、摘要、回退和重玩；成功时输出 `Godot smoke: 0 failure(s)`。

`world_smoke.gd` 另行遍历全图各时期、旅程和专题，验证投影、站序与控制点、缩放拖动后点击、查档与移动隔离、往返站、无旅程、读档和切换四站示例。成功时输出 `World smoke: 0 failure(s)` 及旅程、专题数；旧副本缺少 `topics` 也能运行，但不能替代重导出后的专题一致性检查。

## 在游戏中复用旅程进度

`JourneyProgress.gd` 不依赖场景树，不写回图集。`start(id)` 从首站出发或重新出发；`advance()` 和 `previous()` 仅移动一站，首站后退、末站前进或无效旅程均返回 `false`。每次成功移动都在更新进度后发出一次 `arrived(journey_id: String, stop_index: int, stop: Dictionary)`，站序从 0 起，`stop` 是原站 `{place, story}` 的深拷贝。完整地名、经节和摘要可按 ID 查询。

```gdscript
var atlas := preload("res://AtlasIndex.gd").new()
var progress := preload("res://JourneyProgress.gd").new(atlas)
progress.arrived.connect(func(id, i, stop):
    print(id, i, atlas.tables.places[stop.place].name, atlas.tables.stories[stop.story].ref)
)
progress.start("naomi") # 0，伯利恒，离乡
progress.advance()      # 1，摩押地
var saved := progress.snapshot()
progress.advance()      # 2，伯利恒，归乡，非第 0 站
progress.restore(saved) # 回到第 1 站，不发到站信号
```

`snapshot()` 未出发时返回 `{}`，否则返回可序列化的副本，例如 `{"journey":"naomi","stopIndex":1,"place":"moab","story":"ruth-chooses"}`。由游戏自行保存；`restore(saved)` 校验旅程、整数下标和该站两项 ID，失败返回 `false` 且保持原进度。需要同时保存多条旅程时，可为每条创建独立实例。游戏任务、奖励或对白请另存，不属于研读资料。

`World.tscn` 入树后可调用 `select_period(id)`、`select_journey(id)`、`inspect_place(id)`、`close_dossier()`，这些操作不会触发到站。`select_period("")` 清除时期筛选，`select_journey("")` 回到时期概览。`advance()` 对应界面主按钮（包括出发和末站重来），`previous()` 对应上一站；查档时二者均不移动。场景的 `snapshot()`、`restore(saved)` 与上述独立接口格式相同；读档还会定位旅程，场景的三参数 `arrived` 在界面更新后发出。下方四站示例的信号独立，签名和局部下标不变。

## 四站场景（voyage.json，版本 1）

- `aegean.png`：不含文字、站点或线路的 1720 × 1600 局部底图。
- `voyage.json`：`version` 为 `1`；`id`、`title`、`person`（人物 ID）、`note` 对应原旅程；`period` 为完整时期记录。`map` 包含 `file`、`width`、`height`、`credit`、`bounds`；`attribution` 包含地点署名 `places` 和许可链接 `license`；`stops` 为按旅行顺序排列的数组。
- 每站的 `place`、`story` 是原始 ID；`name`、`lon`、`lat`、`certainty`、`source` 来自地点，`title`、`ref`、`summary` 来自故事。`x`、`y` 是底图像素坐标，以左上为原点、向右向下为正。经纬度用十进制度；等距圆柱投影：`x = round((lon - west) / (east - west) * width)`，`y = round((north - lat) / (north - south) * height)`。场景按实际显示尺寸缩放坐标。
- `Voyage.gd` 发出 `arrived(index: int, stop: Dictionary)`，`index` 从 0 起，`stop` 是该站完整记录的深拷贝。进入场景、重置、前进或后退结束且界面更新后各触发一次。若需接收首站事件，请在 `add_child()` 之前连接：

```gdscript
var voyage = preload("res://Voyage.tscn").instantiate()
voyage.arrived.connect(func(index, stop): print(index, stop.place, stop.story))
add_child(voyage)
```

## 在其他游戏中复用全图集（atlas.json，版本 1）

`godot/atlas.json` 独立于四站场景，收录共享图集中的全部条目。`version` 为数字 `1`。用各表的 `id` 关联数据，不要按姓名或列表位置配对。仅含导读、摘要和出处；导出器不读取或打包 `scripture.local`。

- `periods`、`people`、`stories`、`journeys` 保留原表的顺序和字段，包括人物的 `aliases`、故事的 `ref` 和旅程有序的 `stops`。`books` 为 `data/books.json` 的书卷目录。`references` 将故事中的每一段出处拆为 `{book, chapter, from, to, story}`；章、节从 1 起，首尾均包含。一则故事可有多条记录。
- `topics` 原样收录 `data/topics.json` 的专题数组，每项为 `{id, title, summary, stories}`。`stories` 是按阅读次序排列的故事 ID，不增设旅程、停靠或时间顺序。`tables.topics[id]` 可直接读取专题。
- `lessons` 来自 `data/lessons.json`，每个时期一课，`id` 即时期 ID。每课含 `title`、`intro`、有序的 `steps`（`story` 为故事 ID，`focus` 为阅读提示）及 `quiz`（`question`、`choices`、`correct`、`explanation`、`ref`）。`correct` 是从 0 起的选项下标。
- `glossary` 来自 `data/glossary.json`。每项有 `id`、`term`、`group`、`definition`、示例故事 ID `story`、出处 `ref` 和适用时期 ID 列表 `periods`。同一词条可属于多个时期。
- `bookGuides` 来自 `data/book-guides.json`，是以书卷 ID 为键的对象。每卷有概览 `overview`、阅读问题 `question` 和引用本卷的故事 ID `story`。
- `family` 来自 `data/family.json`。`extra` 是故事人物表之外的补充名录，与 `people` 共用 ID 空间。收录姓名不代表已知亲属关系。`links` 中每条关系含两端人物 ID `from`、`to`，类别 `kind`（`parent` 亲子、`spouse` 配偶、`lineage` 世系、`guardian` 监护、`sibling` 兄弟姐妹）、出处 `ref` 和说明 `note`。可选的 `role` 是 `from` 一方的称谓，`basis` 为关系依据。`parent` 从父母指向子女；不根据姓名、说明或其他关系推断父母。
- `modern` 来自 `data/modern.json`，按地点 ID 收录今名 `name`、地区 `region`、对照类型 `kind`、说明 `note` 和来源 `source`。今名供定位参考，地点坐标与确定程度仍以 `places` 为准。
- `modernBorders` 直接内嵌浏览器与 Godot 共用的 `data/maps/modern-borders.json`，使用 Natural Earth 1:50m 现代边界数据。`source` 为来源，`lines` 每项含争议标记 `disputed` 和折线 `points`（每点 `[经度, 纬度]`）；`labels` 每项为 `[中文地名, 经度, 纬度]`。按全图的 `map.bounds` 投影，不要将现代边界当作历史疆域。
- `world` 来自 `data/world.json`，按时期 ID 收录说明 `note` 和事件列表 `events`。每项 `{date, title, summary, source, story}` 通过 `story` 关联同一时期的故事，供对照阅读。`origins` 年代未定，事件可为空。
- `places` 保留原始经纬度、`certainty` 和 `source`。有 `data/place-notes.json` 补充的地点还包含 `aliases`、`summary`、`ref`。`x`、`y` 用上面的投影公式计算，但对应**全图**而非爱琴海局部图。
- 每个地点的 `periods`、`people`、`stories` 是关联故事中去重的 ID 列表。故事提及某地不等于当事人曾到访。`visits` 只收录实际编入行程的站点，按旅程及站序保留每一次往返。每项 `{journey, stopIndex, story}` 中的 `stopIndex` 是完整旅程的 **0 基**下标；Godot 解析 JSON 数字为浮点数，索引前请转成 `int`。
- `map.file`、`map.regions`、`map.routes` 是相对 Godot 工程根目录的资源路径，对应 `maps/relief.webp`、`maps/regions.json`、`maps/routes.json`。`width`、`height`、`bounds` 和 `projection` 描述东经 0–65°、北纬 10–53° 的等距圆柱底图。`map.credit` 与 `attribution` 保留署名。
- `regions` 文件按 `period` 关联区域，含标注点 `label`、闭合边界 `polygon` 和 `source`；`routes` 文件以 `出发地ID:到达地ID` 为键，仅提供中间控制点。二者坐标均为 `[东经, 北纬]`，不应将控制点当作额外站点。疆域与路线仅作示意。

`AtlasIndex.gd` 可直接在自己的场景中使用，无需加载四站示例。按名字查询可能得到多个人；用 `identity` 显示区分线索，用 `id` 存进度。`stories_at` 接受书名、简称、别名或 ID，不传节号时返回整章。返回的记录为共享数据，游戏状态请另存。

`places_named` 按古名、别名或现代名精确查询，忽略首尾空白和大小写，同名不同 ID 都保留。`places_for` 和 `journeys_for` 按时期查地点和旅程。`stories_for_place` 可选时期，`visits_for` 可选旅程，二者分别查故事关联和有序站次。`journey_stop` 越界或找不到时返回 `{}`；其余列表查询无匹配返回 `[]`。可从 `tables.map` 读取投影参数、从 `tables.attribution` 读取署名。

```gdscript
var atlas := preload("res://AtlasIndex.gd").new()
print(atlas.places_named("Philippi"), atlas.places_for("paul"), atlas.journeys_for("paul"))
print(atlas.stories_for_place("philippi", "paul"))
print(atlas.visits_for("philippi", "paul-2"))
print(atlas.journey_stop("paul-2", 6)) # {place: "philippi", story: "lydia-riverside"}
for story in atlas.stories_for_topic("ports"):
    print(story.title, story.ref)
for topic in atlas.topics_for_story("troas-vision"):
    print(topic.title)
```

```gdscript
var index := preload("res://AtlasIndex.gd").new()
for person in index.people_named("扫罗"):
    print(person.id, person.identity)
for story in index.stories_at("徒", 16, 12):
    print(story.title, story.ref)
    for id in story.places:
        print(index.tables.places[id].name)
```

课程和词条可按 ID 从 `tables.lessons` 和 `tables.glossary` 读取。`terms_for` 按时期筛选词条并保留原顺序。`book_guide` 与 `stories_at` 支持相同的书名输入，找不到时返回空字典；已知书卷 ID 也可直接查 `tables.bookGuides`。

```gdscript
var index := preload("res://AtlasIndex.gd").new()
var lesson: Dictionary = index.tables.lessons["paul"]
for step in lesson.steps:
    print(index.tables.stories[step.story].title, step.focus)
var quiz: Dictionary = lesson.quiz
print(quiz.question, quiz.choices[int(quiz.correct)], quiz.explanation, quiz.ref)
for entry in index.terms_for(lesson.id):
    print(entry.term, entry.definition)
var guide := index.book_guide("徒")
print(guide.overview, guide.question, index.tables.stories[guide.story].title)
```

### 按姓名查人、按 ID 追溯家谱

`family_at("创", 11)` 按 ID 去重返回本章提及的家谱人物，`family_at("创", 11, 24)` 只返回该节的拿鹤和他拉。原始 `family.mentions` 以 `书卷ID:章` 和节号字符串分两层索引；同节出现不表示亲属关系或到访同一地点。

人物及经节索引改编自 Brady Stephenson 的 [BibleData](https://github.com/BradyStephenson/bible-data)（[CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)），筛选亲属记录、合并双向记录并做了中译和校订。分发衍生游戏请保留 `family.source` 并在资料来源中署名。`basis` 的 `explicit` 为来源明列，`inferred` 为推定，`curated` 为编校记录，具体以 `note` 与 `ref` 为准；`inverse` 是 `to` 一方的称谓。

`family_named("雅各")` 去掉输入首尾空白，按姓名或别名精确查找，先返回 `people`，再返回 `family.extra` 中的匹配人物。同名不同 ID 均保留；同一 ID 只出现一次。`people_named` 仍只查故事人物。用 `family_person(id)` 查任一人物，未知 ID 返回 `{}`。`family_for(id)` 按原顺序返回人物作为任一端的全部关系。已收录但没有已知关系的人仍能按姓名和 ID 找到，关系查询与未知 ID 一样返回 `[]`。

`parents_of(id)` 和 `children_of(id)` 只查第一代。`ancestors_of(id, max_depth)` 和 `descendants_of(id, max_depth)` 分别沿 `parent` 逆向、正向逐代查询；省略代数或传负数查全部可达世代，传 `0` 返回 `[]`。不会跨越世系、监护、配偶或兄弟姐妹关系。结果从近到远排列，不含本人；同一 ID 只保留按原关系顺序最先找到的一条最短路径，即使资料有环也会停止。

每项含 `person`（人物记录）、`depth`（代数，从 1 开始）和 `path`（从查询者出发依次经过的原始关系）。向上查时先读 `path[0].from` 得到父母一方；向下查时先读 `path[0].to` 得到子女。两种方向都不改写关系，`role` 始终描述 `from`，不能用它称呼子女。

```gdscript
var index := preload("res://AtlasIndex.gd").new()
for candidate in index.family_named("雅各"):
    print(candidate.id, candidate.identity)
    if index.family_for(candidate.id).is_empty():
        print("暂无已知亲属关系")
for row in index.ancestors_of("jacob", 2):
    print("上溯 ", row.depth, " 代：", row.person.name)
    for link in row.path:
        print(index.family_person(link.to).name, " 的", link.get("role", "父母一方"),
              "：", index.family_person(link.from).name, link.ref, link.get("basis", ""))
for row in index.descendants_of("abraham", 3):
    print("下传 ", row.depth, " 代：", row.person.name)
for link in index.family_for("abraham"):
    var other = link.to if link.from == "abraham" else link.from
    print(index.family_person(other).name, link.kind, link.note, link.ref)
```

### 地点与时期背景

`modern_place` 接受地点 ID，`world_for` 接受时期 ID，后者会保留没有事件时的说明。未知 ID 返回空字典。

```gdscript
var index := preload("res://AtlasIndex.gd").new()
var today := index.modern_place("philippi")
print(today.name, today.region, today.note, today.source)
print(index.tables.modernBorders.source)
var context := index.world_for("patriarchs")
print(context.note)
for event in context.events:
    print(event.date, event.title, index.tables.stories[event.story].title)
```

也可直接载入底图并查找腓立比的所有停靠：

```gdscript
var atlas = JSON.parse_string(FileAccess.get_file_as_string("res://atlas.json"))
assert(atlas.version == 1)
var texture: Texture2D = load("res://" + atlas.map.file)
var journeys := {}
for journey in atlas.journeys:
    journeys[journey.id] = journey
for place in atlas.places:
    if place.id == "philippi":
        print(place.name, Vector2(place.x, place.y) / texture.get_size())
        for visit in place.visits:
            var trip = journeys[visit.journey]
            print(trip.title, trip.stops[int(visit.stopIndex)].story)
```

## 素材

- 地点取自 [OpenBible.info](https://www.openbible.info/geo/)，按 [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) 选取坐标、取整并添加中文标注。每站 `source` 保留对应的原始页面。悬停在游戏内经纬度上可查看来源及许可地址。
- [Natural Earth](https://www.naturalearthdata.com/) 公共领域数据，使用 1:10m 陆地和湖泊矢量、`SR_HR` 与 `NE2_HR_LC_SR_W_DR` 地形。为避免放大整幅地图时海岸线模糊，使用同一来源重绘局部图。导出器读取 `.source/aegean.webp` 与 `.source/bounds.json`。若需重绘，先按仓库 `scripts/relief.py` 的说明准备缓存，再执行 `python godot/render_chart.py <同一缓存目录>` 和 `npm run export:godot`。
- [Noto Sans SC](https://github.com/google/fonts/tree/main/ofl/notosanssc) 的静态 500 字重子集，含 GB 2312 常用汉字、拉丁字母和标点，按 [SIL OFL 1.1](OFL.txt) 分发。新增生僻字时请检查字形覆盖。
