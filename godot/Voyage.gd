extends Control

## Emitted once upon arrival, including the initial station and restarts.
signal arrived(index: int, stop: Dictionary)

const GOLD := Color("#edc27b")
const INK := Color("#102d30")
const LINE := Color("#406060")
const PAPER := Color("#fff1cd")

@onready var chart = $Chart
@onready var dossier = $Dossier
@onready var back: Button = $Journal/Back
@onready var next: Button = $Journal/Next
@onready var story: RichTextLabel = $Journal/Story

var stops: Array = []
var attribution: Dictionary
var current := 0
var moving := false


func _ready() -> void:
	var data = JSON.parse_string(FileAccess.get_file_as_string("res://voyage.json"))
	if not data is Dictionary or data.get("version") != 1 or data.get("stops", []).size() != 4:
		$Journal/Title.text = "航线数据不可用"
		story.text = "请重新运行 npm run export:godot 后再打开此项目。"
		back.disabled = true
		next.disabled = true
		push_error("Invalid voyage.json")
		return

	stops = data.stops
	attribution = data.attribution
	chart.configure(data)
	$Journal/Title.text = data.title
	$Journal/Period.text = "%s    /    %s" % [data.period.name, data.period.date]
	_style_button(back, false)
	_style_button(next, true)
	_style_button($Dossier/Close, false)
	next.pressed.connect(advance)
	chart.advance_requested.connect(advance)
	chart.place_requested.connect(_inspect)
	$Dossier/Close.pressed.connect(_close_dossier)
	back.pressed.connect(previous)
	_arrive(0)


func _inspect(index: int) -> void:
	if moving:
		return
	$Journal.hide()
	chart.inspected = index
	dossier.open(stops[index], index + 1)
	queue_redraw()


func _close_dossier() -> void:
	dossier.hide()
	chart.inspected = -1
	$Journal.show()
	queue_redraw()


func _draw() -> void:
	draw_rect(Rect2(860, 0, 420, 800), INK)
	draw_line(Vector2(860, 0), Vector2(860, 800), GOLD, 2)
	if dossier.visible:
		return
	draw_line(Vector2(900, 355), Vector2(1240, 355), LINE, 1)
	for i in range(stops.size()):
		var point := Vector2(908 + i * 108, 149)
		var color := GOLD if i <= current else LINE
		if i > 0:
			draw_line(point - Vector2(108, 0), point, color, 2)
		draw_circle(point, 6, color)
		if i == current:
			draw_circle(point, 11, color, false, 1.5, true)


func _style_button(button: Button, primary: bool) -> void:
	button.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	button.add_theme_font_size_override("font_size", 19)
	for state in ["normal", "hover", "pressed", "disabled"]:
		var box := StyleBoxFlat.new()
		box.set_corner_radius_all(8)
		box.set_border_width_all(1)
		box.bg_color = GOLD if primary else INK
		box.border_color = GOLD if primary else LINE
		if state == "hover" or state == "pressed":
			box.bg_color = PAPER if primary else LINE
		if state == "disabled":
			box.bg_color = INK
			box.border_color = LINE
		button.add_theme_stylebox_override(state, box)
		var key: String = "font_color" if state == "normal" else "font_%s_color" % state
		button.add_theme_color_override(key, LINE if state == "disabled" else (INK if primary else PAPER))
	button.add_theme_color_override("font_focus_color", INK if primary else PAPER)


func _input(event: InputEvent) -> void:
	if not event is InputEventKey or not event.pressed or event.echo or stops.is_empty():
		return
	if dossier.visible:
		if event.keycode == KEY_ESCAPE:
			_close_dossier()
		elif event.keycode not in [KEY_LEFT, KEY_RIGHT, KEY_SPACE, KEY_R]:
			return
		get_viewport().set_input_as_handled()
		return
	match event.keycode:
		KEY_RIGHT, KEY_SPACE:
			advance()
		KEY_LEFT:
			previous()
		KEY_R:
			if not moving:
				_arrive(0)
		_:
			return
	get_viewport().set_input_as_handled()


func advance() -> void:
	if moving or dossier.visible or stops.is_empty():
		return
	if current == stops.size() - 1:
		_arrive(0)
	else:
		_travel(current + 1)


func previous() -> void:
	if current > 0 and not moving and not dossier.visible:
		_travel(current - 1)


func _travel(target: int) -> void:
	moving = true
	back.disabled = true
	next.disabled = true
	next.text = "前往" + stops[target].name
	var tween := create_tween().set_trans(Tween.TRANS_SINE).set_ease(Tween.EASE_IN_OUT)
	tween.tween_property(chart, "progress", float(target), 0.85)
	tween.tween_callback(_arrive.bind(target))


func _arrive(index: int) -> void:
	moving = false
	current = index
	chart.progress = float(index)
	back.disabled = index == 0
	next.disabled = false
	var last := index == stops.size() - 1
	var stop: Dictionary = stops[index]
	next.text = "重新出发" if last else "下一站    →"
	var status := "本段终点" if last else ("本段起点" if index == 0 else "已抵达")
	$Journal/Status.text = "%s    /    第 %d 站，共 %d 站" % [status, index + 1, stops.size()]
	$Journal/Place.text = stop.name
	$Journal/Coordinates.text = "%.2f° N     %.2f° E     ·     %s" % [stop.lat, stop.lon, stop.certainty]
	$Journal/Coordinates.mouse_filter = Control.MOUSE_FILTER_PASS
	$Journal/Coordinates.tooltip_text = "%s\n%s\n%s" % [attribution.places, stop.source, attribution.license]
	story.clear()
	story.push_color(GOLD)
	story.add_text("%s\n" % stop.title)
	story.pop()
	story.push_color(Color("#b3ccc2"))
	story.push_font_size(16)
	story.add_text("%s\n" % stop.ref)
	story.pop()
	story.pop()
	story.add_text(stop.summary)
	story.scroll_to_line(0)
	queue_redraw()
	arrived.emit(index, stop.duplicate(true))
