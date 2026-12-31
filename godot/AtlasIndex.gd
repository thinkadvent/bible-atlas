extends RefCounted
## Read-only records keyed by stable IDs. Searches return matching records, not mutable game state.

var tables := {}
var _names := {}
var _volumes := {}
var _chapters := {}
var _members := {}
var _family_links := {}


func _init(path: String = "res://atlas.json") -> void:
	if not FileAccess.file_exists(path):
		return
	var atlas = JSON.parse_string(FileAccess.get_file_as_string(path))
	if not atlas is Dictionary or atlas.get("version") != 1:
		return
	for key in ["places", "periods", "stories", "people", "journeys", "books", "lessons", "glossary", "topics"]:
		tables[key] = {}
		for row in atlas.get(key, []):
			tables[key][row.id] = row
	for key in ["map", "attribution", "bookGuides", "family", "modern", "modernBorders", "world"]:
		tables[key] = atlas.get(key, {})
	_index_family()
	for book in tables.books.values():
		for label in [book.id, book.name, book.short] + book.aliases:
			_volumes[label.to_lower()] = book.id
	for entry in atlas.get("references", []):
		var key := "%s:%d" % [entry.book, entry.chapter]
		if not _chapters.has(key):
			_chapters[key] = []
		_chapters[key].append(entry)


func _index_family() -> void:
	_members = tables.people.duplicate()
	for person in tables.family.get("extra", []):
		_members[person.id] = person
	for person in _members.values():
		for label in [person.name] + person.get("aliases", []):
			if not _names.has(label):
				_names[label] = {}
			_names[label][person.id] = person
	for link in tables.family.get("links", []):
		for id in [link.from, link.to]:
			if not _family_links.has(id):
				_family_links[id] = []
			_family_links[id].append(link)


func people_named(label: String) -> Array:
	return family_named(label).filter(func(person): return tables.people.has(person.id))


## Include namesakes and people with no known links, even without a story profile.
func family_named(label: String) -> Array:
	return _names.get(label.strip_edges(), {}).values()


## Family-only people have no story profile. Resolve either kind by ID here.
func family_person(id: String) -> Dictionary:
	return _members.get(id, {})


## Name mentions do not imply that everyone appears in the same scene or family.
func family_at(book: String, chapter: int, verse: int = 0) -> Array:
	var volume: String = _volumes.get(book.strip_edges().to_lower(), "")
	var key := "%s:%d" % [volume, chapter]
	var verses: Dictionary = tables.family.get("mentions", {}).get(key, {})
	var results := {}
	for number in verses:
		if verse != 0 and number != str(verse):
			continue
		for id in verses[number]:
			if _members.has(id):
				results[id] = _members[id]
	return results.values()


## Match either end without reversing the direction of the original relationship.
func family_for(person: String) -> Array:
	return _family_links.get(person, []).duplicate()


func parents_of(id: String) -> Array:
	return ancestors_of(id, 1)


func children_of(id: String) -> Array:
	return descendants_of(id, 1)


## Each result contains a person, depth and original links in traversal order.
func ancestors_of(id: String, max_depth: int = -1) -> Array:
	return _generations(id, true, max_depth)


func descendants_of(id: String, max_depth: int = -1) -> Array:
	return _generations(id, false, max_depth)


func _generations(id: String, upward: bool, max_depth: int) -> Array:
	if not _members.has(id):
		return []
	# Breadth-first: keep one shortest path per person, never revisit the root.
	var seen := {id: true}
	var pending := [{"person": _members[id], "depth": 0, "path": []}]
	var cursor := 0
	while cursor < pending.size():
		var current: Dictionary = pending[cursor]
		cursor += 1
		if max_depth >= 0 and current.depth >= max_depth:
			break
		var here: String = current.person.id
		for link in _family_links.get(here, []):
			if link.kind != "parent" or (link.to if upward else link.from) != here:
				continue
			var next_id: String = link.from if upward else link.to
			if seen.has(next_id) or not _members.has(next_id):
				continue
			seen[next_id] = true
			pending.append({
				"person": _members[next_id],
				"depth": current.depth + 1,
				"path": current.path + [link],
			})
	return pending.slice(1)


func modern_place(place: String) -> Dictionary:
	return tables.get("modern", {}).get(place, {})


## Match a name, alias or modern name, preserving distinct IDs in atlas order.
func places_named(label: String) -> Array:
	var query := label.strip_edges().to_lower()
	var result := []
	if query.is_empty():
		return result
	for place in tables.get("places", {}).values():
		var names: Array = [place.name, modern_place(place.id).get("name", "")] + place.get("aliases", [])
		for candidate in names:
			if candidate.to_lower() == query:
				result.append(place)
				break
	return result


## The period is a story filter, not a test of historical occupation.
func places_for(period: String) -> Array:
	return tables.get("places", {}).values().filter(func(p): return period in p.get("periods", []))


func journeys_for(period: String) -> Array:
	return tables.get("journeys", {}).values().filter(func(j): return j.period == period)


func _stories(ids: Array, period: String = "") -> Array:
	var result := []
	for id in ids:
		var story: Dictionary = tables.get("stories", {}).get(id, {})
		if not story.is_empty() and (period.is_empty() or story.period == period):
			result.append(story)
	return result


func stories_for_topic(topic: String) -> Array:
	return _stories(tables.get("topics", {}).get(topic, {}).get("stories", []))


func topics_for_story(story: String) -> Array:
	return tables.get("topics", {}).values().filter(func(t): return story in t.stories)


func stories_for_place(place: String, period: String = "") -> Array:
	return _stories(tables.get("places", {}).get(place, {}).get("stories", []), period)


## Only actual itinerary entries, including every return to the same place.
func visits_for(place: String, journey: String = "") -> Array:
	var visits: Array = tables.get("places", {}).get(place, {}).get("visits", [])
	return visits.filter(func(v): return journey.is_empty() or v.journey == journey)


func journey_stop(journey: String, stop_index: int) -> Dictionary:
	var stops: Array = tables.get("journeys", {}).get(journey, {}).get("stops", [])
	if stop_index < 0 or stop_index >= stops.size():
		return {}
	var stop: Dictionary = stops[stop_index]
	if not tables.get("places", {}).has(stop.get("place")) or not tables.get("stories", {}).has(stop.get("story")):
		return {}
	return stop


## Keep the period note even when no events can be dated.
func world_for(period: String) -> Dictionary:
	return tables.get("world", {}).get(period, {})


## A term can apply to several periods, regardless of its example story.
func terms_for(period: String) -> Array:
	return tables.get("glossary", {}).values().filter(func(term): return period in term.periods)


## Accept the same names, abbreviations and IDs as stories_at.
func book_guide(book: String) -> Dictionary:
	var volume: String = _volumes.get(book.strip_edges().to_lower(), "")
	return tables.get("bookGuides", {}).get(volume, {})


## Pass zero for verse to get all the stories indexed in this chapter.
func stories_at(book: String, chapter: int, verse: int = 0) -> Array:
	var volume: String = _volumes.get(book.strip_edges().to_lower(), "")
	var matches := {}
	for entry in _chapters.get("%s:%d" % [volume, chapter], []):
		if verse == 0 or (entry.from <= verse and verse <= entry.to):
			matches[entry.story] = tables.stories[entry.story]
	return matches.values()
