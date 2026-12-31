extends Control

signal arrived(journey_id: String, stop_index: int, stop: Dictionary)

const JourneyProgress := preload("res://JourneyProgress.gd")
const GOLD := Color("#edc27b")
const INK := Color("#102d30")
const LINE := Color("#406060")
const PAPER := Color("#fff1cd")
const SEA := Color("#b3ccc2")

@onready var atlas = $Dossier.atlas
@onready var chart = $Map
@onready var periods: OptionButton = $Period
@onready var journeys: OptionButton = $Journey
@onready var places: OptionButton = $Place
@onready var body: RichTextLabel = $Journal/Body
@onready var _progress := JourneyProgress.new(atlas)

var period_id := ""
var journey_id := ""
var _demo: Control


func _ready() -> void:
	for button in [periods, journeys, places, $Demo, $ZoomIn, $ZoomOut, $FitWorld, $FitSelection,
			$Journal/Previous, $Journal/Next, $Dossier/Close]:
		_style_button(button)
	$Demo.pressed.connect(_open_demo)
	if not chart.configure(atlas) or atlas.tables.periods.is_empty():
		$Journal/Title.text = "地图资料不可用"
		body.text = "请检查图集版本、底图与图层是否完整，并重新导入项目。"
		for button in [periods, journeys, places, $ZoomIn, $ZoomOut, $FitWorld, $FitSelection,
				$Journal/Previous, $Journal/Next]:
			button.disabled = true
		return
	$Credit.tooltip_text = "%s\n%s" % [atlas.tables.attribution.get("places", ""), atlas.tables.attribution.get("license", "")]
	_add_item(periods, "全部时期", "")
	for period in atlas.tables.periods.values():
		_add_item(periods, period.name, period.id)
	periods.item_selected.connect(func(i): select_period(periods.get_item_metadata(i)))
	journeys.item_selected.connect(func(i): select_journey(journeys.get_item_metadata(i)))
	places.item_selected.connect(func(i): inspect_place(places.get_item_metadata(i)))
	$FitWorld.pressed.connect(chart.fit_world)
	$FitSelection.pressed.connect(chart.fit_selection)
	$ZoomOut.pressed.connect(func(): chart.zoom_by(0.8, chart.size * 0.5))
	$ZoomIn.pressed.connect(func(): chart.zoom_by(1.25, chart.size * 0.5))
	chart.place_requested.connect(inspect_place)
	$Dossier/Close.pressed.connect(close_dossier)
	$Journal/Previous.pressed.connect(previous)
	$Journal/Next.pressed.connect(advance)
	body.meta_clicked.connect(inspect_place)
	_progress.arrived.connect(_on_arrival)
	if not select_journey("abraham"):
		select_period("")


func _add_item(menu: OptionButton, title: String, id: String) -> void:
	menu.add_item(title)
	menu.set_item_metadata(menu.item_count - 1, id)


func _pick(menu: OptionButton, id: String) -> void:
	for i in menu.item_count:
		if menu.get_item_metadata(i) == id:
			menu.select(i)
			return


## The empty period is the unfiltered atlas. Never fall back to an unrelated route.
func select_period(id: String) -> bool:
	return _preview(id, "")


func select_journey(id: String) -> bool:
	if id and not atlas.tables.journeys.has(id):
		return false
	return _preview(atlas.tables.journeys[id].period if id else period_id, id)


func _preview(period: String, journey: String) -> bool:
	if period and not atlas.tables.periods.has(period):
		return false
	period_id = period
	journey_id = journey
	var trips: Array = atlas.journeys_for(period) if period else atlas.tables.journeys.values()
	var entries: Array = atlas.places_for(period) if period else atlas.tables.places.values()
	_pick(periods, period)
	journeys.clear()
	_add_item(journeys, "本期无逐站旅程" if trips.is_empty() else "选择旅程", "")
	journeys.disabled = trips.is_empty()
	for trip in trips:
		_add_item(journeys, trip.title, trip.id)
	_pick(journeys, journey)
	places.clear()
	_add_item(places, "查阅地点  ·  %d" % entries.size(), "")
	places.set_item_disabled(0, true)
	for place in entries:
		_add_item(places, place.name, place.id)
	close_dossier()
	chart.display(period, entries, atlas.tables.journeys.get(journey, {}))
	_refresh()
	return true


func inspect_place(id: String) -> bool:
	var place: Dictionary = atlas.tables.places.get(id, {})
	if place.is_empty() or (period_id and period_id not in place.get("periods", [])):
		return false
	chart.inspected = id
	chart.reveal(id)
	_pick(places, id)
	$Journal.hide()
	$Dossier/Close.text = "关闭档案"
	$Dossier.open({"place": id})
	queue_redraw()
	return true


func close_dossier() -> void:
	chart.inspected = ""
	places.select(0)
	$Dossier.hide()
	$Journal.show()
	queue_redraw()


## A preview does not replace the currently saved journey. Only departing does.
func snapshot() -> Dictionary:
	return _progress.snapshot()


func restore(saved: Dictionary) -> bool:
	if not _progress.restore(saved):
		return false
	return select_journey(saved.journey)


func advance() -> bool:
	if _demo or $Dossier.visible or not journey_id:
		return false
	var state := snapshot()
	if state.get("journey") != journey_id or state.stopIndex == atlas.tables.journeys[journey_id].stops.size() - 1:
		return _progress.start(journey_id)
	return _progress.advance()


func previous() -> bool:
	if _demo or $Dossier.visible or snapshot().get("journey") != journey_id:
		return false
	return _progress.previous()


func _on_arrival(id: String, index: int, stop: Dictionary) -> void:
	_refresh()
	arrived.emit(id, index, stop)


func _line(text: String, color: Color = PAPER, font_size: int = 18) -> void:
	body.push_color(color)
	body.push_font_size(font_size)
	body.add_text(text + "\n")
	body.pop()
	body.pop()


func _refresh() -> void:
	body.clear()
	var period: Dictionary = atlas.tables.periods.get(period_id, {})
	$Journal/Period.text = "%s    /    %s" % [period.name, period.date] if period_id else "圣经历史地图集"
	$Journal/Previous.visible = not journey_id.is_empty()
	$Journal/Next.visible = not journey_id.is_empty()
	if journey_id:
		_show_trip(atlas.tables.journeys[journey_id])
	else:
		_show_overview(period)
	body.scroll_to_line(0)
	queue_redraw()


func _show_overview(period: Dictionary) -> void:
	$Journal/Status.text = "%d 个地点    /    %d 条旅程" % [places.item_count - 1, journeys.item_count - 1]
	$Journal/Title.text = "时期概览" if period_id else "全部时期"
	$Journal/Help.text = "点地图或地点列表查阅档案，不会推进旅程"
	if not period_id:
		_line("按时期筛选地点，或从旅程列表选择一段行程。点地图上的地名可查阅各时期的故事、人物与停靠。\n")
		for entry in atlas.tables.periods.values():
			_line("%s    /    %s" % [entry.name, entry.date], SEA, 16)
		return
	_line(period.summary + "\n")
	if journeys.disabled:
		_line("本期没有可逐站前进的旅程。\n", GOLD)
	_line("本期故事    /    提及地点不等于到访\n", SEA, 16)
	for story in atlas.tables.stories.values():
		if story.period == period_id:
			_line(story.title, GOLD, 19)
			_line(story.ref + ("    ·    无定位" if story.places.is_empty() else ""), SEA, 16)
			_line(story.summary + "\n")


func _show_trip(trip: Dictionary) -> void:
	var state := snapshot()
	var index: int = state.stopIndex if state.get("journey") == trip.id else -1
	var total: int = trip.stops.size()
	chart.set_station(index)
	$Journal/Previous.disabled = index <= 0
	$Journal/Next.text = "出发" if index < 0 else ("重新出发" if index == total - 1 else "下一站    →")
	$Journal/Help.text = "点站名查档案    ·    编号按完整行程排列"
	if index < 0:
		$Journal/Status.text = "旅程预览    /    共 %d 站" % total
		$Journal/Title.text = trip.title
		_line(trip.summary + "\n")
	else:
		var place: Dictionary = atlas.tables.places[state.place]
		var story: Dictionary = atlas.tables.stories[state.story]
		$Journal/Status.text = "已抵达    /    第 %d 站，共 %d 站" % [index + 1, total]
		$Journal/Title.text = place.name
		_line(story.title, GOLD, 21)
		_line(story.ref, SEA, 16)
		_line(story.summary + "\n")
	_line(trip.get("note", "") + "\n", SEA, 16)
	_line("行程站点    /    点名称查阅", GOLD, 16)
	for i in total:
		var stop: Dictionary = trip.stops[i]
		body.push_meta(stop.place)
		_line("%02d     %s" % [i + 1, atlas.tables.places[stop.place].name], GOLD if i == index else PAPER)
		body.pop()


func _unhandled_key_input(event: InputEvent) -> void:
	if _demo or not event.pressed or event.echo:
		return
	if $Dossier.visible and event.keycode == KEY_ESCAPE:
		close_dossier()
	elif event.keycode == KEY_RIGHT:
		advance()
	elif event.keycode == KEY_LEFT:
		previous()
	else:
		return
	get_viewport().set_input_as_handled()


func _open_demo() -> void:
	if _demo:
		return
	_demo = preload("res://Voyage.tscn").instantiate()
	add_child(_demo)
	var back := Button.new()
	back.text = "返回全域地图"
	back.position = Vector2(35, 34)
	back.size = Vector2(154, 46)
	_style_button(back)
	_demo.add_child(back)
	back.pressed.connect(func():
		_demo.queue_free()
		_demo = null
	)


func _style_button(button: Button) -> void:
	var primary := button == $Journal/Next
	button.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	for state in ["normal", "hover", "pressed", "disabled"]:
		var box := StyleBoxFlat.new()
		box.set_corner_radius_all(7)
		box.set_border_width_all(1)
		box.content_margin_left = 14
		box.content_margin_right = 14
		box.border_color = GOLD if primary else LINE
		box.bg_color = GOLD if primary else INK
		if state == "hover" or state == "pressed":
			box.bg_color = PAPER if primary else LINE
		button.add_theme_stylebox_override(state, box)
		var key: String = "font_color" if state == "normal" else "font_%s_color" % state
		button.add_theme_color_override(key, Color("#84a19a") if state == "disabled" else (INK if primary else PAPER))
	button.add_theme_color_override("font_focus_color", INK if primary else PAPER)


func _draw() -> void:
	draw_rect(Rect2(860, 0, 420, 800), INK)
	draw_line(Vector2(860, 0), Vector2(860, 800), GOLD, 2)
	if not $Dossier.visible:
		draw_line(Vector2(896, 206), Vector2(1244, 206), LINE, 1)
