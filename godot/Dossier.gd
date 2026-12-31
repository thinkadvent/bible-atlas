extends Control

const GOLD := Color("#edc27b")
const SEA := Color("#b3ccc2")
const PAPER := Color("#fff1cd")
const LINE := Color("#406060")

@onready var tabs: TabBar = $Tabs
@onready var body: RichTextLabel = $Body

var atlas := preload("res://AtlasIndex.gd").new()
var catalog: Dictionary = atlas.tables
var place := {}


func _ready() -> void:
	_style_tabs()
	var padding := StyleBoxEmpty.new()
	padding.content_margin_right = 10
	body.add_theme_stylebox_override("normal", padding)
	tabs.tab_changed.connect(_read)


func open(stop: Dictionary, number: int = 0) -> void:
	place = catalog.get("places", {}).get(stop.place, {})
	var location := stop if place.is_empty() else place
	$Number.text = "地点档案    /    %02d" % number if number else "地点档案    /    各时期"
	$Place.text = location.get("name", stop.place)
	$Coordinates.text = "暂无定位"
	if location.get("lat") != null and location.get("lon") != null:
		$Coordinates.text = "北纬 %.2f°    东经 %.2f°    ·    %s" % [location.lat, location.lon, location.get("certainty", "")]
	$Coordinates.tooltip_text = "OpenBible.info  ·  CC BY 4.0\n" + location.get("source", "")
	show()
	tabs.visible = not place.is_empty()
	if place.is_empty():
		body.text = "地点资料未找到，请重新运行 npm run export:godot。"
		return
	tabs.set_tab_title(0, "故事  %d" % place.get("stories", []).size())
	tabs.set_tab_title(1, "人物  %d" % place.get("people", []).size())
	tabs.set_tab_title(2, "停靠  %d" % place.get("visits", []).size())
	if tabs.current_tab == 0:
		_read(0)
	else:
		tabs.current_tab = 0


func _style_tabs() -> void:
	tabs.tab_count = 3
	tabs.mouse_default_cursor_shape = CURSOR_POINTING_HAND
	for state in ["selected", "unselected", "hovered"]:
		var style := StyleBoxFlat.new()
		style.bg_color = Color("#214044") if state == "hovered" else Color.TRANSPARENT
		style.border_width_bottom = 2
		style.border_color = LINE if state == "unselected" else GOLD
		style.set_content_margin_all(10)
		style.content_margin_left = 27
		style.content_margin_right = 27
		tabs.add_theme_stylebox_override("tab_" + state, style)
		tabs.add_theme_color_override("font_%s_color" % state, SEA if state == "unselected" else GOLD)


func _line(text: String, color: Color, font_size: int) -> void:
	body.push_color(color)
	body.push_font_size(font_size)
	body.add_text(text + "\n")
	body.pop()
	body.pop()


func _read(tab: int) -> void:
	body.clear()
	match tab:
		0:
			_aliases(place)
			if place.has("summary"):
				_line(place.summary, PAPER, 18)
				_line(place.get("ref", "") + "\n", SEA, 15)
			var modern := atlas.modern_place(place.id)
			if not modern.is_empty():
				_line("今名对照    /    " + modern.kind, GOLD, 16)
				_line("%s    ·    %s" % [modern.name, modern.region], PAPER, 18)
				_line(modern.note + "\n", SEA, 16)
			for story in atlas.stories_for_place(place.id):
				_line(story.title, GOLD, 20)
				_line("%s    /    %s" % [catalog.periods[story.period].name, story.ref], SEA, 16)
				_line(story.summary + "\n", PAPER, 18)
		1:
			_line("关联故事中的人物，不一定都曾到访。\n", SEA, 16)
			for id in place.get("people", []):
				var person: Dictionary = catalog.people[id]
				_line(person.name, GOLD, 20)
				_line(person.identity, SEA, 16)
				_aliases(person)
				_line(person.summary + "\n", PAPER, 18)
		2:
			_line("按完整行程编号，往返分别列出。\n", SEA, 16)
			for visit in atlas.visits_for(place.id):
				_visit(visit)
			if place.get("visits", []).is_empty():
				_line("没有收录在此停靠的行程。", PAPER, 18)
	body.scroll_to_line(0)


func _aliases(record: Dictionary) -> void:
	var aliases := PackedStringArray()
	for alias in record.get("aliases", []):
		if not record.get("summary", "").contains(alias):
			aliases.append(alias)
	if not aliases.is_empty():
		_line("又名：" + "、".join(aliases), SEA, 16)


func _visit(visit: Dictionary) -> void:
	var journey: Dictionary = catalog.journeys[visit.journey]
	var story: Dictionary = catalog.stories[visit.story]
	var stops: Array = journey.stops
	var index := int(visit.stopIndex)
	var leg := PackedStringArray()
	for i in range(maxi(0, index - 1), mini(stops.size(), index + 2)):
		leg.append(catalog.places[stops[i].place].name)
	_line(journey.title, GOLD, 20)
	_line("第 %d 站，共 %d 站    /    %s" % [index + 1, stops.size(), story.ref], SEA, 16)
	_line(" → ".join(leg), PAPER, 18)
	_line(story.title + "\n", SEA, 16)
