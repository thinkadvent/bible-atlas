extends Control

signal advance_requested
signal place_requested(index: int)

const PLATE := preload("res://aegean.png")
const FONT := preload("res://NotoSansSC-Subset.ttf")
const INK := Color("#102d30")
const GOLD := Color("#f3c778")
const PAPER := Color("#fff1cd")
const RED := Color("#a13e25")
const TAUPE := Color("#234249a0")
const LABEL_OFFSETS := [Vector2(34, 23), Vector2(43, -23), Vector2(36, -30), Vector2(-35, -26)]

var stops: Array
var points := PackedVector2Array()
var labels: Array[Rect2] = []
var inspected := -1:
	set(value):
		inspected = value
		_update_cursor()
		queue_redraw()
var hovered := -1:
	set(value):
		if hovered != value:
			hovered = value
			_update_cursor()
			queue_redraw()
var progress := 0.0:
	set(value):
		progress = value
		queue_redraw()


func configure(data: Dictionary) -> void:
	var scale_factor := size / Vector2(data.map.width, data.map.height)
	stops = data.stops
	for i in range(stops.size()):
		var stop: Dictionary = stops[i]
		points.append(Vector2(stop.x, stop.y) * scale_factor)
		var width := FONT.get_string_size(_label(i), HORIZONTAL_ALIGNMENT_LEFT, -1, 19).x + 26
		var anchor: Vector2 = points[i] + LABEL_OFFSETS[i]
		labels.append(Rect2(anchor - Vector2(width if i == 3 else 0, 21), Vector2(width, 42)))
	mouse_exited.connect(func(): hovered = -1)
	_update_cursor()
	queue_redraw()


func _update_cursor() -> void:
	mouse_default_cursor_shape = CURSOR_POINTING_HAND if inspected < 0 or hovered >= 0 else CURSOR_ARROW


func _label(i: int) -> String:
	return "%02d   %s" % [i + 1, stops[i].name]


func _hit(at: Vector2) -> int:
	# The two mainland stops are close; resolve overlapping hit areas by distance.
	var nearest := -1
	var distance := 26.0
	for i in range(points.size()):
		if labels[i].has_point(at):
			return i
		var d := points[i].distance_to(at)
		if d <= distance:
			nearest = i
			distance = d
	return nearest


func _gui_input(event: InputEvent) -> void:
	if event is InputEventMouseMotion:
		hovered = _hit(event.position)
	if event is InputEventMouseButton and event.button_index == MOUSE_BUTTON_LEFT and event.pressed:
		accept_event()
		var index := _hit(event.position)
		if index >= 0:
			place_requested.emit(index)
		elif inspected == -1:
			advance_requested.emit()


# The schematic arcs skirt Imbros and Thasos; the last leg is overland.
func _position(leg: int, fraction: float) -> Vector2:
	var start := points[leg]
	var end := points[leg + 1]
	if leg == 0:
		return start.bezier_interpolate(Vector2(555, 612), Vector2(471, 480), end, fraction)
	if leg == 1:
		return start.bezier_interpolate(Vector2(432, 303), Vector2(330, 240), end, fraction)
	return start.lerp(end, fraction)


func _draw() -> void:
	draw_texture_rect(PLATE, Rect2(Vector2.ZERO, size), false)
	if points.is_empty():
		return
	draw_rect(Rect2(15, 15, 830, 770), Color("#26464880"), false, 1)
	draw_rect(Rect2(19, 19, 822, 762), Color("#fff1cd99"), false, 2)
	_compass(Vector2(764, 95))
	draw_string(FONT, Vector2(80, 84), "马 其 顿", HORIZONTAL_ALIGNMENT_LEFT, -1, 28, TAUPE)
	draw_string(FONT, Vector2(198, 620), "爱   琴   海", HORIZONTAL_ALIGNMENT_LEFT, -1, 34, TAUPE)
	draw_string(FONT, Vector2(204, 652), "A E G E A N    S E A", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, TAUPE)

	for leg in range(points.size() - 1):
		var segments := 32 if leg < 2 else 5
		for step in range(segments):
			var a := _position(leg, float(step) / segments)
			var b := _position(leg, (step + 0.65) / segments)
			var done := leg + float(step) / segments < progress
			draw_line(a, b, PAPER, 6, true)
			draw_line(a, b, RED if done else INK, 3, true)

	for i in range(points.size()):
		_marker(i)
	if not is_equal_approx(progress, roundf(progress)):
		var leg := floori(progress)
		var p := _position(leg, progress - leg)
		draw_circle(p, 20, INK, true, -1, true)
		if leg < 2:
			_sail(p)
		else:
			draw_circle(p, 9, GOLD, true, -1, true)
	var hint := "点地名查看档案，点空白前进" if inspected < 0 else "点地名切换档案，Esc 返回"
	_plate(Rect2(36, 733, 788, 34), Color("#102d30cd"))
	draw_string(FONT, Vector2(49, 756),
			"底图：Natural Earth   ·   地点改编：OpenBible.info (CC BY 4.0)   ·   路线示意",
			HORIZONTAL_ALIGNMENT_LEFT, -1, 15, PAPER)
	draw_string(FONT, Vector2(49, 756), hint, HORIZONTAL_ALIGNMENT_RIGHT, 762, 15, GOLD)


func _marker(i: int) -> void:
	var point := points[i]
	var active := is_equal_approx(progress, i)
	var anchor: Vector2 = point + LABEL_OFFSETS[i]
	draw_line(point, anchor, INK, 2, true)
	var selected := inspected == i
	if selected or hovered == i:
		_plate(labels[i].grow(2), INK if selected else GOLD)
	_plate(labels[i], GOLD if selected else (RED if active else INK))
	draw_string(FONT, labels[i].position + Vector2(13, 28), _label(i),
			HORIZONTAL_ALIGNMENT_LEFT, -1, 19, INK if selected else PAPER)
	if active:
		draw_circle(point, 24, RED, false, 2, true)
		draw_circle(point, 20, RED, true, -1, true)
		if i < 2:
			_sail(point)
		else:
			draw_circle(point, 10, GOLD, true, -1, true)
	else:
		draw_circle(point, 10, PAPER, true, -1, true)
		draw_circle(point, 7, RED if i < progress else INK, true, -1, true)


func _sail(p: Vector2) -> void:
	draw_colored_polygon([p + Vector2(-12, 5), p + Vector2(12, 5),
		p + Vector2(7, 10), p + Vector2(-7, 10)], GOLD)
	draw_colored_polygon([p + Vector2(-10, 3), p + Vector2(1, -13), p + Vector2(1, 3)], PAPER)
	draw_colored_polygon([p + Vector2(3, 3), p + Vector2(3, -8), p + Vector2(10, 3)], GOLD)


func _plate(rect: Rect2, fill: Color) -> void:
	var box := StyleBoxFlat.new()
	box.bg_color = fill
	box.set_corner_radius_all(6)
	box.shadow_size = 3
	box.shadow_offset = Vector2(0, 2)
	draw_style_box(box, rect)


func _compass(p: Vector2) -> void:
	draw_circle(p, 37, INK, false, 1.5, true)
	draw_circle(p, 33, INK, false, 0.8, true)
	for i in range(8):
		var dir := Vector2.UP.rotated(i * PI / 4.0)
		var tip := p + dir * (45 if i % 2 == 0 else 25)
		draw_colored_polygon([tip, p, p + dir.rotated(PI / 4) * 10], RED if i == 0 else INK)
		draw_colored_polygon([tip, p, p + dir.rotated(-PI / 4) * 10], PAPER)
	draw_circle(p, 4, INK, true, -1, true)
	draw_string(FONT, p - Vector2(6, 50), "N", HORIZONTAL_ALIGNMENT_LEFT, -1, 16, INK)
