extends Control
## The camera and hit testing share the exported plate's pixel coordinates.
## A map gesture can request a dossier, never a journey step.

signal place_requested(place_id: String)

const AtlasIndex := preload("res://AtlasIndex.gd")
const FONT := preload("res://NotoSansSC-Subset.ttf")
const INK := Color("#153b3e")
const PAPER := Color("#fff6dc")
const RUST := Color("#a64025")
const GOLD := Color("#ffcc73")
const MAX_ZOOM := 48.0

var zoom := 1.0
var center := Vector2.ZERO
var points := {} # Only located places in the chosen period.
var inspected := "":
	set(id):
		inspected = id
		queue_redraw()
var current := -1

var _plate: Texture2D
var _bounds: Dictionary
var _regions: Array
var _routes: Dictionary
var _period := ""
var _places := {}
var _stops: Array
var _legs: Array[PackedVector2Array] = []
var _numbers := {}
var _labels := {}
var _hover := ""
var _press := Vector2.INF
var _dragging := false


func configure(atlas: AtlasIndex) -> bool:
	var map: Dictionary = atlas.tables.get("map", {})
	if map.get("projection") != "equirectangular":
		return false
	var path: String = "res://" + map.get("file", "")
	if not ResourceLoader.exists(path, "Texture2D"):
		return false
	var plate: Texture2D = load(path)
	if not plate or plate.get_size() != Vector2(map.get("width", 0), map.get("height", 0)):
		return false
	_bounds = map.get("bounds", {})
	if not _bounds.has_all(["west", "east", "north", "south"]):
		return false
	var regions = _layer(map.get("regions", ""))
	var routes = _layer(map.get("routes", ""))
	if not regions is Array or not routes is Dictionary:
		return false
	_plate = plate
	_regions = regions
	_routes = routes
	mouse_exited.connect(func(): _set_hover(""))
	return true


func _layer(path: String) -> Variant:
	if not FileAccess.file_exists("res://" + path):
		return null
	return JSON.parse_string(FileAccess.get_file_as_string("res://" + path))


func project(point: Array) -> Vector2:
	return Vector2(
		(point[0] - _bounds.west) / (_bounds.east - _bounds.west),
		(_bounds.north - point[1]) / (_bounds.north - _bounds.south)
	) * _plate.get_size()


func display(period: String, places: Array, journey: Dictionary) -> void:
	_period = period
	_stops = journey.get("stops", [])
	inspected = ""
	current = -1
	_set_hover("")
	points.clear()
	_places.clear()
	_legs.clear()
	_numbers.clear()
	for place in places:
		_places[place.id] = place
		if place.get("x") != null and place.get("y") != null:
			points[place.id] = Vector2(place.x, place.y)
	for i in range(_stops.size()):
		var id: String = _stops[i].place
		# One marker per place, but retain every visit and every leg in order.
		if not _numbers.has(id):
			_numbers[id] = []
		_numbers[id].append(str(i + 1))
		if i == 0:
			continue
		var start: String = _stops[i - 1].place
		var leg := PackedVector2Array()
		if points.has(start) and points.has(id):
			leg.append(points[start])
			for bend in _routes.get(start + ":" + id, []):
				leg.append(project(bend))
			leg.append(points[id])
		_legs.append(leg)
	fit_selection()


func _unit() -> float:
	return minf(size.x / _plate.get_width(), size.y / _plate.get_height())


func _screen(point: Vector2) -> Vector2:
	return size * 0.5 + (point - center) * (_unit() * zoom)


func screen_point(id: String) -> Vector2:
	return _screen(points[id]) if points.has(id) else Vector2.INF


func _camera(target: Vector2, level: float) -> void:
	zoom = clampf(level, 1.0, MAX_ZOOM)
	var plate_size := _plate.get_size()
	var half_view := (size / (2 * _unit() * zoom)).min(plate_size * 0.5)
	center = target.clamp(half_view, plate_size - half_view)
	_labels.clear()
	queue_redraw()


func fit_world() -> void:
	_camera(_plate.get_size() * 0.5, 1.0)


func fit_selection() -> void:
	if _period.is_empty() or points.is_empty():
		fit_world()
		return
	var extent := PackedVector2Array()
	for segment in _legs:
		extent.append_array(segment)
	if extent.is_empty():
		extent = PackedVector2Array(points.values())
	var rect := Rect2(extent[0], Vector2.ZERO)
	for point in extent:
		rect = rect.expand(point)
	var scale_to_fit := (size - Vector2(200, 145)) / rect.size.max(Vector2(125, 125))
	_camera(rect.get_center(), minf(scale_to_fit.x, scale_to_fit.y) / _unit())


func reveal(id: String) -> void:
	if points.has(id) and not Rect2(Vector2.ZERO, size).grow(-46).has_point(screen_point(id)):
		_camera(points[id], zoom)


func set_station(index: int) -> void:
	current = index if index >= 0 and index < _stops.size() else -1
	if current >= 0:
		reveal(_stops[current].place)
	queue_redraw()


func zoom_by(factor: float, anchor: Vector2) -> void:
	var level := clampf(zoom * factor, 1.0, MAX_ZOOM)
	var offset := (anchor - size * 0.5) / _unit()
	_camera(center + offset * (1.0 / zoom - 1.0 / level), level)


func _hit(at: Vector2) -> String:
	var nearest := ""
	var distance := 14.0
	for id in points:
		var d := at.distance_to(screen_point(id))
		if d < distance:
			nearest = id
			distance = d
	if not nearest.is_empty():
		return nearest
	for id in _labels:
		if _labels[id].has_point(at):
			return id
	return ""


func _set_hover(id: String) -> void:
	_hover = id
	tooltip_text = "" if id.is_empty() else "%s · %s" % [_places[id].name, _places[id].get("certainty", "")]
	mouse_default_cursor_shape = CURSOR_POINTING_HAND if id else CURSOR_DRAG
	queue_redraw()


func _gui_input(event: InputEvent) -> void:
	if not _plate:
		return
	if event is InputEventMouseMotion:
		if _press != Vector2.INF and event.button_mask & MOUSE_BUTTON_MASK_LEFT:
			if _dragging or _press.distance_to(event.position) > 5:
				_dragging = true
				_camera(center - event.relative / (_unit() * zoom), zoom)
				accept_event()
		var id := "" if _dragging else _hit(event.position)
		if id != _hover:
			_set_hover(id)
	if event is InputEventMouseButton:
		if event.button_index in [MOUSE_BUTTON_WHEEL_UP, MOUSE_BUTTON_WHEEL_DOWN] and event.pressed:
			zoom_by(1.25 if event.button_index == MOUSE_BUTTON_WHEEL_UP else 0.8, event.position)
			_set_hover(_hit(event.position))
			accept_event()
		elif event.button_index == MOUSE_BUTTON_LEFT:
			accept_event()
			if event.pressed:
				_press = event.position
			else:
				if not _dragging and _press.distance_to(event.position) <= 5:
					var id := _hit(event.position)
					if id:
						place_requested.emit(id)
				_press = Vector2.INF
			_dragging = false


func _draw() -> void:
	if not _plate or _bounds.is_empty():
		return
	draw_texture_rect(_plate, Rect2(_screen(Vector2.ZERO), _plate.get_size() * _unit() * zoom), false)
	for region in _regions:
		if region.period == _period:
			_draw_region(region)
	for i in range(_legs.size()):
		_draw_leg(_legs[i], i < current)
	_draw_markers()


func _draw_region(region: Dictionary) -> void:
	var ring := PackedVector2Array()
	for point in region.polygon:
		ring.append(_screen(project(point)))
	var color := Color.from_string(region.color, INK)
	draw_colored_polygon(ring, Color(color, 0.27))
	draw_polyline(ring, Color(color.darkened(0.35), 0.76), 1.5, true)
	var label := _screen(project(region.label)) + Vector2(-100, 6)
	draw_string_outline(FONT, label, region.name, HORIZONTAL_ALIGNMENT_CENTER, 200, 17, 4, Color(PAPER, 0.7))
	draw_string(FONT, label, region.name, HORIZONTAL_ALIGNMENT_CENTER, 200, 17, Color(INK, 0.78))


func _draw_leg(leg: PackedVector2Array, done: bool) -> void:
	var line := PackedVector2Array()
	for point in leg:
		line.append(_screen(point))
	if line.size() < 2:
		return
	var color := RUST if done else INK
	draw_polyline(line, Color(PAPER, 0.9), 6, true)
	draw_polyline(line, color, 3, true)
	var middle := line.size() / 2
	var delta := line[middle] - line[middle - 1]
	if delta.length() > 46:
		var tip := line[middle - 1] + delta * 0.55
		var dir := delta.normalized()
		draw_colored_polygon([tip + dir * 6, tip - dir * 6 + dir.orthogonal() * 6,
				tip - dir * 6 - dir.orthogonal() * 6], color)


func _draw_markers() -> void:
	_labels.clear()
	var visible_area := Rect2(Vector2.ZERO, size)
	var active: String = _stops[current].place if current >= 0 else ""
	# Reserve marker space first; label priority goes to reading and travel.
	var occupied: Array[Rect2] = []
	var ids := {}
	# Hover changes color only: moving a label under the pointer makes clicks unreliable.
	for id in [inspected, active] + _numbers.keys() + points.keys():
		var point := screen_point(id)
		if not visible_area.has_point(point) or ids.has(id):
			continue
		ids[id] = point
		occupied.append(Rect2(point - Vector2(8, 8), Vector2(16, 16)))
	for id in ids:
		var title: String = _places[id].name
		if _numbers.has(id):
			title = "/".join(_numbers[id]) + "  " + title
		var width := FONT.get_string_size(title, HORIZONTAL_ALIGNMENT_LEFT, -1, 16).x + 18
		for shift in [Vector2(13, -15), Vector2(-width - 13, -15), Vector2(-width / 2, -44), Vector2(-width / 2, 14)]:
			var box := Rect2(ids[id] + shift, Vector2(width, 30))
			if not visible_area.encloses(box) or occupied.any(func(rect): return rect.intersects(box)):
				continue
			occupied.append(box.grow(3))
			_labels[id] = box
			var highlighted: bool = id == inspected or id == _hover
			var fill := RUST if id == active else (INK if _numbers.has(id) else Color("#40605c"))
			draw_rect(box, GOLD if highlighted else fill)
			draw_string(FONT, box.position + Vector2(9, 21), title, HORIZONTAL_ALIGNMENT_LEFT,
					-1, 16, INK if highlighted else PAPER)
			break
	var order := ids.keys()
	order.reverse()
	for id in order:
		var point: Vector2 = ids[id]
		var radius := 9 if id == active else (7 if _numbers.has(id) else 5)
		draw_circle(point, radius + 2, PAPER, true, -1, true)
		draw_circle(point, radius, RUST if id == active else (INK if _numbers.has(id) else Color("#598d80")), true, -1, true)
		if id == inspected or id == _hover:
			draw_circle(point, 14, INK, false, 5, true)
			draw_circle(point, 14, GOLD, false, 3, true)
