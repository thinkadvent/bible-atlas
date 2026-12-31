extends SceneTree

const EXPECTED := ["troas", "samothrace", "neapolis", "philippi"]

var scene := preload("res://Voyage.tscn").instantiate()
var visited: Array[String] = []
var failures := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(condition: bool, message: String) -> void:
	if not condition:
		push_error(message)
		failures += 1


func _arrived(index: int, stop: Dictionary) -> void:
	visited.append(stop.place)
	_check(EXPECTED[index] == stop.place, "站点次序不匹配")
	_check(scene.get_node("Journal/Place").text == stop.name, "地名未更新")
	_check(scene.get_node("Journal/Story").get_parsed_text().contains(stop.ref), "缺少经文出处")
	_check(scene.get_node("Journal/Story").get_parsed_text().contains(stop.summary), "缺少故事")
	_check(scene.get_node("Chart").progress == index, "抵达时标记未就位")
	print("arrived(%d): %s / %s" % [index, stop.name, stop.ref])


func _key(code: Key) -> void:
	var event := InputEventKey.new()
	event.pressed = true
	event.keycode = code
	root.push_input(event, true)


func _click(at: Vector2) -> void:
	for pressed in [true, false]:
		var event := InputEventMouseButton.new()
		event.button_index = MOUSE_BUTTON_LEFT
		event.position = at
		event.pressed = pressed
		root.push_input(event, true)


func _check_study(index, atlas: Dictionary) -> void:
	var catalog: Dictionary = index.tables
	_check(catalog.lessons.size() == atlas.periods.size(), "时期课程数量不符")
	_check(not catalog.glossary.is_empty(), "缺少词条")
	_check(catalog.bookGuides.size() == atlas.books.size(), "书卷导读数量不符")
	for period in atlas.periods:
		var lesson: Dictionary = catalog.lessons.get(period.id, {})
		_check(not lesson.is_empty(), "缺少课程：" + period.id)
		if lesson.is_empty():
			continue
		for step in lesson.steps:
			_check(catalog.stories.get(step.story, {}).get("period") == period.id, "课程故事不符：" + step.story)
		var answer := int(lesson.quiz.correct)
		_check(answer >= 0 and answer < lesson.quiz.choices.size(), "答案下标越界：" + period.id)
		var terms: Array = index.terms_for(period.id)
		_check(terms == atlas.glossary.filter(func(term): return period.id in term.periods),
				"时期词条不符：" + period.id)
	for term in catalog.glossary.values():
		_check(catalog.stories.has(term.story), "词条故事不存在：" + term.id)
	for book in atlas.books:
		var guide: Dictionary = index.book_guide(book.short)
		_check(guide == catalog.bookGuides.get(book.id) and catalog.stories.has(guide.get("story")),
				"书卷导读检索失败：" + book.name)
	_check(index.book_guide("未知书卷").is_empty(), "未知书卷不应有导读")
	_check(index.terms_for("unknown").is_empty(), "未知时期不应有词条")


func _check_family(index, atlas: Dictionary) -> void:
	_check(index.tables.people.size() == atlas.people.size(), "家谱附加人物不应混入故事人物表")
	_check(not atlas.family.links.is_empty(), "家谱缺少关系")
	_check(index.family_at("创", 11, 24).map(func(p): return p.id) == ["bd-nahor_1", "terah"],
			"创世记 11:24 的拿鹤应是他拉的父亲")
	_check(index.family_at("Genesis", 11).filter(func(p): return p.name == "拿鹤").size() == 2,
			"全章检索应保留两位拿鹤")
	_check(index.family_at("创世记", 51).is_empty(), "未知章节不应有人物")
	var earliest: Array = index.ancestors_of("abraham").filter(func(row): return row.depth == 19)
	_check(earliest.map(func(row): return row.person.id) == ["adam", "eve"], "创世记世系不完整")
	var by_id := {}
	for link in atlas.family.links:
		for id in [link.from, link.to]:
			_check(not index.family_person(id).is_empty(), "家谱引用未知人物：" + id)
			if not by_id.has(id):
				by_id[id] = []
			by_id[id].append(link)
	for person in atlas.people + atlas.family.extra:
		_check(index.family_person(person.id) == person, "家谱人物检索失败：" + person.id)
		for label in [person.name] + person.get("aliases", []):
			_check(person in index.family_named(label), "家谱姓名检索遗漏：" + person.id)
		var links: Array = by_id.get(person.id, [])
		_check(index.family_for(person.id) == links, "家谱关系检索失败：" + person.id)
		var parents := links.filter(func(link): return link.kind == "parent" and link.to == person.id)
		var children := links.filter(func(link): return link.kind == "parent" and link.from == person.id)
		_check(index.parents_of(person.id).map(func(row): return row.path[0]) == parents,
				"父母关系不符：" + person.id)
		_check(index.children_of(person.id).map(func(row): return row.path[0]) == children,
				"子女关系不符：" + person.id)
	var up: Array = index.ancestors_of("jacob", 3).filter(func(row): return row.person.id == "terah")
	_check(up.size() == 1 and up[0].depth == 3
			and up[0].path.map(func(link): return link.from) == ["isaac", "abraham", "terah"],
			"雅各上溯三代应能经以撒、亚伯拉罕找到他拉")
	var down: Array = index.descendants_of("terah", 3).filter(func(row): return row.person.id == "jacob")
	_check(down.size() == 1 and down[0].depth == 3
			and down[0].path.map(func(link): return link.to) == ["abraham", "isaac", "jacob"],
			"他拉下传三代应能经亚伯拉罕、以撒找到雅各")
	_check(index.family_named("未知姓名").is_empty(), "未知姓名不应有家谱记录")
	_check(index.family_person("unknown").is_empty(), "未知人物不应有家谱记录")
	_check(index.family_for("unknown").is_empty(), "未知人物不应有家谱关系")
	_check(index.ancestors_of("unknown").is_empty() and index.descendants_of("unknown").is_empty(),
			"未知人物不应有祖先或后代")


func _check_family_paths() -> void:
	# Isolated fixture: two paths to a shared ancestor, plus a deliberately invalid cycle.
	var index := preload("res://AtlasIndex.gd").new("")
	var father := {"from": "a", "to": "child", "kind": "parent", "role": "父亲", "ref": "甲"}
	var mother := {"from": "b", "to": "child", "kind": "parent", "role": "母亲", "basis": "乙"}
	var first := {"from": "root", "to": "a", "kind": "parent"}
	index.tables = {
		"people": {"child": {"id": "child", "name": "同名", "aliases": ["别名"]}},
		"family": {
			"extra": [
				{"id": "a", "name": "甲"}, {"id": "b", "name": "乙"},
				{"id": "root", "name": "丙"}, {"id": "other", "name": "丁"},
				{"id": "alone", "name": "同名", "aliases": ["另名", "同名"]},
			],
			"links": [
				father, mother, first, {"from": "root", "to": "b", "kind": "parent"},
				{"from": "child", "to": "root", "kind": "parent"},
				{"from": "other", "to": "a", "kind": "lineage"},
				{"from": "b", "to": "other", "kind": "guardian"},
			],
		},
	}
	index._index_family()
	_check(index.family_named(" 同名 ").map(func(p): return p.id) == ["child", "alone"],
			"同名人物合并或重复")
	_check(index.people_named("同名") == index.family_named("别名") and index.people_named("另名").is_empty(),
			"故事姓名检索混入家谱独有人物")
	_check(index.family_named("另名") == [index.family_person("alone")] and index.family_for("alone").is_empty()
			and index.ancestors_of("alone").is_empty() and index.descendants_of("alone").is_empty(),
			"无已知关系者应可检索且无亲属结果")
	var up := index.ancestors_of("child")
	var down := index.descendants_of("root")
	_check(up == [
		{"person": index.family_person("a"), "depth": 1, "path": [father]},
		{"person": index.family_person("b"), "depth": 1, "path": [mother]},
		{"person": index.family_person("root"), "depth": 2, "path": [father, first]},
	], "祖先应保留称谓、出处、层级和最短路径，不应跨世系、重复或成环")
	_check(down.map(func(row): return row.person.id) == ["a", "b", "child"]
			and down.back().depth == 2 and down.back().path == [first, father],
			"后代不应跨监护关系、重复或成环，路径应从查询者出发")
	_check(index.parents_of("child") == up.slice(0, 2) and index.children_of("root") == down.slice(0, 2)
			and index.ancestors_of("child", 0).is_empty(), "家谱层级限制不符")


func _check_context(index, atlas: Dictionary) -> void:
	for key in ["family", "modern", "modernBorders", "world"]:
		if not atlas.has(key):
			_check(false, "请重新导出图集，缺少：" + key)
			return
	_check(index.tables.modernBorders == atlas.modernBorders, "现代边界图层不符")
	_check_family(index, atlas)
	_check_family_paths()
	for place in atlas.places:
		_check(index.modern_place(place.id) == atlas.modern.get(place.id), "古今地名不符：" + place.id)
	for period in atlas.periods:
		var context: Dictionary = index.world_for(period.id)
		_check(context == atlas.world.get(period.id), "世界史资料不符：" + period.id)
		for event in context.get("events", []):
			_check(index.tables.stories.get(event.story, {}).get("period") == period.id,
					"世界史关联故事时期不符：" + event.story)
	_check(index.modern_place("unknown").is_empty(), "未知地点不应有古今地名对照")
	_check(index.world_for("unknown").is_empty(), "未知时期不应有世界史资料")


func _check_atlas() -> void:
	var atlas = JSON.parse_string(FileAccess.get_file_as_string("res://atlas.json"))
	_check(atlas is Dictionary and atlas.get("version") == 1, "缺少全图集或版本不匹配")
	if not atlas is Dictionary:
		return
	var map: Dictionary = atlas.map
	var relief: Texture2D = load("res://" + map.file)
	_check(relief != null and relief.get_size() == Vector2(map.width, map.height), "全图底图尺寸不符")
	for path in [map.routes, map.regions]:
		var layer = JSON.parse_string(FileAccess.get_file_as_string("res://" + path))
		_check(layer != null and not layer.is_empty(), "未能读取图层：" + path)
	var catalog: Dictionary = scene.get_node("Dossier").catalog
	var index = scene.get_node("Dossier").atlas
	_check_study(index, atlas)
	_check_context(index, atlas)
	_check(index.people_named("扫罗").map(func(p): return p.id) == ["saul", "paul"], "同名人物被合并")
	_check(index.people_named("矶法").front().id == "peter", "别名无法检索")
	_check(index.stories_at("徒", 16, 12).size() == 2, "经节交集不符")
	_check(index.stories_at("acts", 16, 13).front().id == "lydia-riverside", "书卷 ID 检索失败")
	_check(index.stories_at("使徒行传", 16).size() >= 6, "章节检索失败")
	_check(index.stories_at("使徒行传", 29).is_empty(), "不存在的章节不应返回结果")
	for journey in atlas.journeys:
		for i in range(journey.stops.size()):
			var stop: Dictionary = journey.stops[i]
			var visits: Array = catalog.places[stop.place].visits
			_check(visits.any(func(v): return v.journey == journey.id and v.stopIndex == i and v.story == stop.story),
					"地点索引遗漏行程：%s / %d" % [journey.id, i])


func _inspect_places(chart: Control, data: Dictionary) -> void:
	var dossier := scene.get_node("Dossier")
	var tabs: TabBar = dossier.get_node("Tabs")
	var body: RichTextLabel = dossier.get_node("Body")
	for i in range(data.stops.size()):
		_click(chart.points[i])
		_check(dossier.visible and chart.inspected == i, "点击标记未打开对应档案")
		_check(dossier.get_node("Place").text == data.stops[i].name, "档案地名不符")
		_check(body.get_parsed_text().contains(data.stops[i].ref), "档案缺少经文出处")
	_check(body.get_parsed_text().contains("监牢里的夜歌"), "档案遗漏非行程节点的故事")
	_check(body.get_parsed_text().contains("使徒行传 20:1–6"), "档案遗漏其他章节")
	await process_frame
	_click(tabs.global_position + tabs.get_tab_rect(1).get_center())
	_check(body.get_parsed_text().contains("吕底亚"), "缺少相关人物")
	_click(tabs.global_position + tabs.get_tab_rect(2).get_center())
	var text := body.get_parsed_text()
	_check(text.contains("保罗第二次宣教之旅") and text.contains("保罗第三次宣教之旅"), "未保留多次到访")
	_click(Vector2(500, 500))
	_key(KEY_SPACE)
	_key(KEY_RIGHT)
	_key(KEY_R)
	_check(dossier.visible and not scene.moving and visited == ["troas"], "档案误触发旅行")
	_click(dossier.get_node("Close").get_global_rect().get_center())
	_check(not dossier.visible and chart.inspected == -1, "未关闭地点档案")
	_check(scene.get_node("Journal").visible and chart.progress == 0, "关闭档案未还原行程")


func _run() -> void:
	scene.arrived.connect(_arrived)
	root.add_child(scene)
	await process_frame
	_check_atlas()
	var data = JSON.parse_string(FileAccess.get_file_as_string("res://voyage.json"))
	var chart = scene.get_node("Chart")
	var map_size := Vector2(data.map.width, data.map.height)
	_check(chart.PLATE.get_size() == map_size, "底图尺寸与 JSON 不符")
	var b: Dictionary = data.map.bounds
	for i in range(data.stops.size()):
		var stop: Dictionary = data.stops[i]
		var projected := Vector2(
			(stop.lon - b.west) / (b.east - b.west),
			(b.north - stop.lat) / (b.north - b.south)
		) * map_size
		_check(projected.distance_to(Vector2(stop.x, stop.y)) < 0.71, "像素坐标错误")
		_check(projected.distance_to(chart.points[i] / chart.size * map_size) < 0.71, "地图标记偏移")
	await _inspect_places(chart, data)
	_key(KEY_LEFT)
	_check(visited == ["troas"], "首站不应后退")
	_key(KEY_SPACE)
	_key(KEY_RIGHT)
	_click(chart.points[2])
	_check(not scene.get_node("Dossier").visible, "移动途中不应打开档案")
	_check(visited.size() == 1, "移动中不应提前抵达")
	await create_timer(1).timeout
	_click(chart.labels[0].get_center())
	_check(chart.inspected == 0 and scene.get_node("Dossier").visible, "地名标签未打开档案")
	_key(KEY_LEFT)
	_key(KEY_ESCAPE)
	_check(chart.inspected == -1 and not scene.moving and chart.progress == 1, "Esc 返回时行程改变")
	_click(Vector2(500, 500))
	await create_timer(1).timeout
	_click(Vector2(1130, 680))
	await create_timer(1).timeout
	_check(visited == EXPECTED, "空格、地图或按钮点击未依序到达四站")
	_key(KEY_LEFT)
	await create_timer(1).timeout
	_key(KEY_RIGHT)
	await create_timer(1).timeout
	_key(KEY_SPACE)
	_check(visited.slice(4) == ["neapolis", "philippi", "troas"], "后退或重玩失败")
	_key(KEY_R)
	_check(visited.size() == 8 and visited.back() == "troas", "重置失败")
	scene.queue_free()
	print("Godot smoke: %d failure(s)" % failures)
	quit(1 if failures else 0)
