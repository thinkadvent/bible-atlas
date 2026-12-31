extends RefCounted
## One game's cursor, independent of the selected map, dossier and atlas records.

signal arrived(journey_id: String, stop_index: int, stop: Dictionary)

const AtlasIndex := preload("res://AtlasIndex.gd")

var _atlas: AtlasIndex
var _state := {}


func _init(atlas: AtlasIndex) -> void:
	_atlas = atlas


func snapshot() -> Dictionary:
	return _state.duplicate()


## Parsed JSON numbers can be floats. Reject stale saves, never truncate or wrap an index.
func restore(saved: Dictionary) -> bool:
	var id = saved.get("journey")
	var pos = saved.get("stopIndex")
	if not id is String or not saved.get("place") is String or not saved.get("story") is String:
		return false
	if not (pos is int or pos is float):
		return false
	if not is_finite(pos) or pos < 0 or pos >= _atlas.tables.get("journeys", {}).get(id, {}).get("stops", []).size():
		return false
	if pos != int(pos):
		return false
	var stop := _atlas.journey_stop(id, int(pos))
	if stop.is_empty() or saved.get("place") != stop.place or saved.get("story") != stop.story:
		return false
	_set_position(id, int(pos), stop)
	return true


## Starting again is an explicit restart, including when already at the first stop.
func start(journey_id: String) -> bool:
	return _move(journey_id, 0)


func advance() -> bool:
	return not _state.is_empty() and _move(_state.journey, _state.stopIndex + 1)


func previous() -> bool:
	return not _state.is_empty() and _move(_state.journey, _state.stopIndex - 1)


func _move(id: String, pos: int) -> bool:
	var stop := _atlas.journey_stop(id, pos)
	if stop.is_empty():
		return false
	_set_position(id, pos, stop)
	arrived.emit(id, pos, stop.duplicate(true))
	return true


func _set_position(id: String, pos: int, stop: Dictionary) -> void:
	_state = {"journey": id, "stopIndex": pos, "place": stop.place, "story": stop.story}
