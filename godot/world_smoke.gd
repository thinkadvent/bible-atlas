extends SceneTree

const AtlasIndex := preload("res://AtlasIndex.gd")
const JourneyProgress := preload("res://JourneyProgress.gd")

var scene = preload("res://World.tscn").instantiate()
var arrivals := []
var failures := 0


func _initialize() -> void:
	_run.call_deferred()


func _check(ok: bool, message: String) -> void:
	if not ok:
		failures += 1
		push_error(message)


func _mouse(at: Vector2, pressed: bool, button := MOUSE_BUTTON_LEFT) -> void:
	var event := InputEventMouseButton.new()
	event.position = at
	event.button_index = button
	event.pressed = pressed
	root.push_input(event, true)


func _click(at: Vector2) -> void:
	_mouse(at, true)
	_mouse(at, false)


func _button(path: String) -> void:
	_click(scene.get_node(path).get_global_rect().get_center())


func _key(code: Key) -> void:
	var event := InputEventKey.new()
	event.keycode = code
	event.pressed = true
	root.push_input(event, true)


func _select(menu: OptionButton, id: String) -> void:
	for i in menu.item_count:
		if menu.get_item_metadata(i) == id:
			menu.select(i)
			menu.item_selected.emit(i)
			return
	_check(false, "菜单中缺少 ID：" + id)


func _queries(index: AtlasIndex) -> void:
	var tables := index.tables
	_check(index.places_named(" PHILIPPI ") == [tables.places.philippi], "地名别称无法检索")
	_check(tables.places.philippi in index.places_named(index.modern_place("philippi").name), "今名无法检索")
	_check(index.places_named(" ").is_empty() and index.stories_for_place("unknown").is_empty()
			and index.visits_for("unknown").is_empty() and index.journeys_for("unknown").is_empty()
			and index.places_for("unknown").is_empty(), "空查询或未知 ID 不应产生记录")
	for place in tables.places.values():
		var stories: Array = tables.stories.values().filter(func(s): return place.id in s.places)
		_check(index.stories_for_place(place.id) == stories, "故事索引不符：" + place.id)
		_check(index.visits_for(place.id) == place.visits, "停靠索引不符：" + place.id)
	_check(index.stories_for_place("jerusalem", "paul").all(func(s): return s.period == "paul"), "时期筛选失效")
	_check(index.stories_for_place("philippi").any(func(s): return s.id == "philippi-prison")
			and not index.visits_for("philippi").any(func(v): return v.story == "philippi-prison"),
			"故事提及不应自动编入旅程")
	_check(index.visits_for("bethlehem", "naomi").map(func(v): return int(v.stopIndex)) == [0, 2],
			"返程不应合并")
	_check(index.journey_stop("paul-2", 6) == {"place": "philippi", "story": "lydia-riverside"},
			"全图不应沿用四站局部下标")
	for topic in tables.topics.values():
		var stories := index.stories_for_topic(topic.id)
		_check(stories.map(func(s): return s.id) == topic.stories, "专题顺序不符：" + topic.id)
	for story_id in tables.stories:
		_check(index.topics_for_story(story_id) == tables.topics.values().filter(func(t): return story_id in t.stories),
				"反查专题不符：" + story_id)
	_check(index.stories_for_topic("?").is_empty() and index.topics_for_story("?").is_empty(), "未知专题与故事")
	var fixture := AtlasIndex.new("")
	fixture.tables = {
		"places": {"a": {"id": "a", "name": "同名"}, "b": {"id": "b", "name": "乙", "aliases": ["同名"]}},
		"topics": {"route": {"id": "route", "stories": ["b", "a"]}},
		"stories": {"a": {"id": "a"}, "b": {"id": "b"}},
	}
	_check(fixture.places_named("同名").map(func(p): return p.id) == ["a", "b"], "不同地点不应按同名合并")
	_check(fixture.stories_for_topic("route").map(func(s): return s.id) == ["b", "a"]
			and fixture.visits_for("a").is_empty(), "专题次序不应影响行程")
	scene.chart.display("", fixture.tables.places.values(), {})
	_check(scene.chart.points.is_empty(), "无定位不应放在地图原点")


func _progress(index: AtlasIndex) -> void:
	var progress := JourneyProgress.new(index)
	var events := []
	progress.arrived.connect(func(id, pos, stop):
		events.append([id, pos, stop.place, stop.story])
		stop.place = "changed"
	)
	_check(not progress.advance() and not progress.previous() and not progress.start("unknown"), "未出发不应步进")
	var expected := []
	for trip in index.tables.journeys.values():
		_check(progress.start(trip.id) and not progress.previous(), "未能停在首站：" + trip.id)
		for i in trip.stops.size():
			if i > 0:
				_check(progress.advance(), "未能前进：" + trip.id)
			var stop: Dictionary = trip.stops[i]
			expected.append([trip.id, i, stop.place, stop.story])
			_check(stop.place != "changed", "信号接收者改写了共享图集")
		_check(not progress.advance(), "终点不可越界：" + trip.id)
	_check(events == expected, "全旅程站序或到站次数不符")
	var state := progress.snapshot()
	for bad in [-1, 0.5, "2", null, INF, NAN, 9999]:
		var invalid := state.duplicate()
		invalid.stopIndex = bad
		_check(not progress.restore(invalid), "无效下标应拒绝：" + str(bad))
	for key in ["place", "story", "journey"]:
		var invalid := state.duplicate()
		invalid[key] = "unknown"
		_check(not progress.restore(invalid), "失效的 ID 应拒绝：" + key)
		invalid.erase(key)
		_check(not progress.restore(invalid), "缺字段应拒绝：" + key)
	_check(progress.snapshot() == state and events == expected, "读档失败不能改变进度或到站")
	state.place = "edited"
	_check(progress.snapshot().place != "edited", "存档应与进度隔离")


func _layers(index: AtlasIndex) -> void:
	var chart = scene.chart
	_select(scene.periods, "")
	_check(chart.points.size() == index.tables.places.size(), "全图未显示所有定位点")
	for place in index.tables.places.values():
		var projected: Vector2 = chart.project([place.lon, place.lat])
		_check(projected.distance_to(chart.points[place.id]) <= 0.71, "全图投影不符：" + place.id)
	for period in index.tables.periods:
		_select(scene.periods, period)
		await process_frame
		var ids: Array = index.tables.places.values().filter(func(p): return period in p.periods).map(func(p): return p.id)
		_check(chart.points.keys() == ids and scene.places.item_count == ids.size() + 1, "时期地点错误：" + period)
		var trips: Array = index.tables.journeys.values().filter(func(j): return j.period == period)
		_check(scene.journeys.item_count == trips.size() + 1, "时期旅程错误：" + period)
	for trip in index.tables.journeys.values():
		_check(scene.select_journey(trip.id) and scene.period_id == trip.period, "切换旅程未同步时期：" + trip.id)
		await process_frame
		for path in ["Journal/Title", "Journal/Period", "Journal/Help", "Credit"]:
			_check(scene.get_global_rect().encloses(scene.get_node(path).get_global_rect()), "场景文字溢出：" + path)
		_check(chart._legs.size() == trip.stops.size() - 1, "旅程段数不符：" + trip.id)
		for i in chart._legs.size():
			var a: String = trip.stops[i].place
			var b: String = trip.stops[i + 1].place
			var leg: PackedVector2Array = chart._legs[i]
			_check(leg[0] == chart.points[a] and leg[-1] == chart.points[b], "旅程连线次序不符")
			_check(leg.size() == 2 + chart._routes.get(a + ":" + b, []).size(), "路线控制点不符")
	_select(scene.periods, "origins")
	_check(scene.journeys.disabled and scene.journey_id == "" and chart._legs.is_empty()
			and not scene.advance() and not scene.inspect_place("philippi"), "远古不应回退到其他时期")
	_check(not scene.select_period("?") and not scene.select_journey("?") and scene.period_id == "origins",
			"未知选择不应覆盖当前时期")
	_check(arrivals.is_empty() and scene.snapshot().is_empty(), "预览触发到站")


func _map_input() -> void:
	_select(scene.periods, "patriarchs")
	_select(scene.journeys, "abraham")
	var chart = scene.chart
	_button("FitWorld")
	_check(is_equal_approx(chart.zoom, 1.0), "全图按钮失效")
	_button("ZoomIn")
	_check(chart.zoom > 1.0, "放大按钮失效")
	_button("ZoomOut")
	_button("FitSelection")
	var at: Vector2 = chart.screen_point("haran") + chart.global_position
	var before: float = chart.zoom
	_mouse(at, true, MOUSE_BUTTON_WHEEL_UP)
	_mouse(at, false, MOUSE_BUTTON_WHEEL_UP)
	_check(chart.zoom > before and at.distance_to(chart.screen_point("haran") + chart.global_position) < 0.1,
			"滚轮应以鼠标所指为缩放中心")
	var offset := Vector2(34, 26)
	var drag := InputEventMouseMotion.new()
	drag.button_mask = MOUSE_BUTTON_MASK_LEFT
	drag.relative = offset
	drag.position = at + offset
	_mouse(at, true)
	root.push_input(drag, true)
	_mouse(at + offset, false)
	_check(not scene.get_node("Dossier").visible and (at + offset).distance_to(chart.screen_point("haran") + chart.global_position) < 0.1,
			"拖动应平移地图而不查阅")
	_click(at + offset)
	_check(chart.inspected == "haran", "平移缩放后标记命中错误")
	_key(KEY_ESCAPE)
	_check(chart.inspected.is_empty() and arrivals.is_empty(), "关闭档案不应出发")
	_button("FitSelection")
	await process_frame
	_check(chart._labels.has("haran"), "旅程缺少哈兰地名")
	if chart._labels.has("haran"):
		_click(chart.global_position + chart._labels.haran.get_center())
		_check(chart.inspected == "haran" and arrivals.is_empty(), "点击地名应只查档案")
		_button("Dossier/Close")


func _arrived(id: String, pos: int, stop: Dictionary) -> void:
	_check(scene.snapshot() == {"journey": id, "stopIndex": pos, "place": stop.place, "story": stop.story},
			"信号早于进度更新")
	_check(scene.chart.current == pos and scene.body.get_parsed_text().contains(scene.atlas.tables.stories[stop.story].ref),
			"信号早于地图或故事更新")
	arrivals.append(stop.story)
	stop.place = "edited"


func _journey_input() -> void:
	_select(scene.periods, "judges")
	_select(scene.journeys, "naomi")
	_button("Journal/Next")
	_check(not scene.previous() and scene.snapshot().place == "bethlehem", "首站不应后退")
	_button("Journal/Next")
	var save: Dictionary = scene.snapshot()
	_select(scene.places, "bethlehem")
	_key(KEY_RIGHT)
	_click(Vector2(51, 254))
	_check(not scene.advance() and not scene.previous() and scene.snapshot() == save, "查资料误移动")
	_button("Dossier/Close")
	_button("Journal/Next")
	_check(scene.snapshot().place == "bethlehem" and scene.snapshot().stopIndex == 2,
			"返程同地点应保留完整站次")
	_button("Journal/Previous")
	_check(arrivals == ["naomi-departure", "ruth-chooses", "ruth-gleans", "ruth-chooses"], "前进或回退信号错误")
	_select(scene.periods, "paul")
	_select(scene.journeys, "paul-2")
	_select(scene.places, "philippi")
	var dossier = scene.get_node("Dossier")
	_check(dossier.visible and dossier.body.get_parsed_text().contains("监牢里的夜歌"), "档案缺少非停靠故事")
	dossier.tabs.current_tab = 1
	_check(dossier.body.get_parsed_text().contains("吕底亚"), "档案缺少相关人物")
	dossier.tabs.current_tab = 2
	_check(dossier.body.get_parsed_text().contains("保罗第三次宣教之旅"), "查资料应看到其他行程的停靠")
	_key(KEY_ESCAPE)
	_check(scene.snapshot() == save and scene.chart.current == -1, "新旅程预览不应覆盖已存进度")
	_check(scene.restore(JSON.parse_string(JSON.stringify(save))) and scene.chart.current == 1
			and scene.journey_id == "naomi" and arrivals.size() == 4, "读档应还原地图但不重复到站")
	_button("Demo")
	await process_frame
	_check(scene.has_node("Voyage") and not scene.advance(), "四站场景未独立打开")
	_click(Vector2(96, 52))
	await process_frame
	_check(not scene.has_node("Voyage") and scene.snapshot() == save and arrivals.size() == 4, "返回全图时进度改变")


func _run() -> void:
	scene.arrived.connect(_arrived)
	root.add_child(scene)
	await process_frame
	var index: AtlasIndex = scene.atlas
	_check(scene.journey_id == "abraham" and scene.chart.current == -1, "默认应预览亚伯拉罕，不自动出发")
	_queries(index)
	_progress(index)
	await _layers(index)
	await _map_input()
	await _journey_input()
	print("World smoke: %d failure(s); %d journeys, %d topics" % [failures, index.tables.journeys.size(), index.tables.topics.size()])
	scene.queue_free()
	quit(1 if failures else 0)
