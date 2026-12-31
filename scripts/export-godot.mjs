import assert from 'node:assert/strict'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'
import sharp from 'sharp'
import { books, passages } from '../src/atlas/references.ts'
import bookGuides from '../data/book-guides.json' with { type: 'json' }
import family from '../data/family.json' with { type: 'json' }
import glossary from '../data/glossary.json' with { type: 'json' }
import lessons from '../data/lessons.json' with { type: 'json' }
import modernBorders from '../data/maps/modern-borders.json' with { type: 'json' }
import modern from '../data/modern.json' with { type: 'json' }
import notes from '../data/place-notes.json' with { type: 'json' }
import topics from '../data/topics.json' with { type: 'json' }
import world from '../data/world.json' with { type: 'json' }

const data = new URL('../data/', import.meta.url)
const atlas = JSON.parse(await readFile(new URL('atlas.json', data), 'utf8'))
const project = new URL('../godot/', import.meta.url)
const ids = ['troas', 'samothrace', 'neapolis', 'philippi']
const bounds = JSON.parse(await readFile(new URL('.source/bounds.json', project), 'utf8'))
const image = sharp(await readFile(new URL('.source/aegean.webp', project)))
const { width, height } = await image.metadata()
assert.equal(width / height, 860 / 800, '底图比例与场景不符')
assert.equal(atlas.version, 1)

function byId(rows) {
  const index = new Map(rows.map(row => [row.id, row]))
  assert.equal(index.size, rows.length, '图集 ID 重复')
  return id => {
    assert.ok(index.has(id), `找不到 ID: ${id}`)
    return index.get(id)
  }
}

const getJourney = byId(atlas.journeys)
const getPlace = byId(atlas.places)
const getStory = byId(atlas.stories)
const getPerson = byId(atlas.people)
const getPeriod = byId(atlas.periods)

function validateStudyLinks() {
  byId(topics)
  for (const topic of topics) {
    assert.deepEqual(Object.keys(topic).sort(), ['id', 'stories', 'summary', 'title'],
      `专题字段与导出约定不符：${topic.id}`)
    for (const field of [topic.id, topic.title, topic.summary]) {
      assert.ok(typeof field === 'string' && field.trim(), `专题缺少 ID、标题或摘要：${topic.id}`)
    }
    assert.ok(Array.isArray(topic.stories) && topic.stories.length, `专题缺少故事：${topic.id}`)
    for (const id of topic.stories) getStory(id)
  }
  const getLesson = byId(lessons)
  assert.equal(lessons.length, atlas.periods.length, '每个时期应有一课')
  for (const { id } of atlas.periods) {
    const { steps, quiz } = getLesson(id)
    assert.ok(steps.length, `课程缺少步骤：${id}`)
    for (const step of steps) {
      assert.equal(getStory(step.story).period, id, `课程与故事时期不符：${id} / ${step.story}`)
    }
    assert.ok(Number.isInteger(quiz.correct) && quiz.correct >= 0 && quiz.correct < quiz.choices.length,
      `答案下标无效：${id}`)
    assert.ok(passages(quiz.ref).length, `测验出处无效：${id}`)
  }
  byId(glossary)
  for (const term of glossary) {
    getStory(term.story)
    for (const period of term.periods) getPeriod(period)
    assert.ok(passages(term.ref).length, `词条出处无效：${term.id}`)
  }
  assert.equal(Object.keys(bookGuides).length, books.length, '书卷导读数与目录不符')
  for (const { id } of books) {
    assert.ok(Object.hasOwn(bookGuides, id), `缺少书卷导读：${id}`)
    const story = getStory(bookGuides[id].story)
    assert.ok(passages(story.ref).some(range => range.book === id), `导读故事未引用本卷：${id}`)
  }
}

function validateContextLinks() {
  // Family-only records must never satisfy a story's reference to an atlas person.
  const getMember = byId([...atlas.people, ...family.extra])
  const kinds = new Set(['parent', 'spouse', 'lineage', 'guardian', 'sibling'])
  for (const { from, to, kind, ref } of family.links) {
    getMember(from)
    getMember(to)
    assert.notEqual(from, to, `家谱关系指向自身：${from}`)
    assert.ok(kinds.has(kind), `未知家谱关系：${kind}`)
    assert.ok(passages(ref).length, `家谱出处无效：${from} → ${to} / ${ref}`)
  }

  assert.equal(Object.keys(modern).length, atlas.places.length, '古今地名对照数与地点数不符')
  for (const { id } of atlas.places) {
    assert.ok(Object.hasOwn(modern, id), `缺少古今地名对照：${id}`)
  }
  assert.equal(Object.keys(world).length, atlas.periods.length, '世界史分期与图集不符')
  for (const { id } of atlas.periods) {
    assert.ok(Object.hasOwn(world, id), `缺少世界史资料：${id}`)
    const { events } = world[id]
    assert.ok(Array.isArray(events) && (id === 'origins' || events.length), `世界史事件缺失：${id}`)
    for (const { story } of events) {
      assert.equal(getStory(story).period, id, `世界史事件与故事时期不符：${id} / ${story}`)
    }
  }
}

function projectPoint({ id, lon, lat }, { bounds, width, height }) {
  assert.ok(Number.isFinite(lon) && lon >= bounds.west && lon <= bounds.east, id)
  assert.ok(Number.isFinite(lat) && lat >= bounds.south && lat <= bounds.north, id)
  const x = Math.round((lon - bounds.west) / (bounds.east - bounds.west) * width)
  const y = Math.round((bounds.north - lat) / (bounds.north - bounds.south) * height)
  return { x, y }
}

const journey = getJourney('paul-2')
const start = journey.stops.findIndex(stop => stop.place === ids[0])
assert.ok(start >= 0, 'paul-2 缺少起点')
const section = journey.stops.slice(start, start + ids.length)
assert.deepEqual(section.map(stop => stop.place), ids, '请核对马其顿四站的顺序')

const stops = section.map(({ place, story }) => {
  const { name, lon, lat, certainty, source } = getPlace(place)
  const { title, ref, summary } = getStory(story)
  for (const field of [name, certainty, source, title, ref, summary]) {
    assert.ok(typeof field === 'string' && field.trim(), `缺少 ${place} 的故事、地名或出处`)
  }
  const { x, y } = projectPoint({ id: place, lon, lat }, { bounds, width, height })
  return { place, name, lon, lat, x, y, certainty, source, story, title, ref, summary }
})

const { id, title, person, note } = journey
const period = getPeriod(journey.period)
const map = { file: 'aegean.png', width, height, bounds, credit: 'Natural Earth' }
const attribution = {
  places: 'OpenBible.info (CC BY 4.0)，选取地点、坐标取整并补充中文标注。',
  license: 'https://creativecommons.org/licenses/by/4.0/',
}
const voyage = { version: 1, id, title, person, period, note, map, attribution, stops }

// A story can mention a place without describing a visit. Only journey stops
// contribute visits, including return trips to the same place in one journey.
function indexPlaces(map, notes) {
  const { places, stories, journeys } = atlas
  const index = new Map(places.map(place => [place.id, {
    ...place, ...projectPoint(place, map),
    periods: new Set(), people: new Set(), stories: new Set(), visits: [],
  }]))
  for (const [id, { aliases, summary, ref }] of Object.entries(notes)) {
    assert.ok(index.has(id), `未知地点的补充说明：${id}`)
    Object.assign(index.get(id), { aliases, summary, ref })
  }
  for (const story of stories) {
    getPeriod(story.period)
    for (const person of story.people) getPerson(person)
    for (const id of story.places) {
      const place = index.get(id)
      assert.ok(place, `${story.id} 引用了未知地点 ${id}`)
      place.periods.add(story.period)
      for (const person of story.people) place.people.add(person)
      place.stories.add(story.id)
    }
  }
  for (const journey of journeys) {
    journey.stops.forEach(({ place, story }, stopIndex) => {
      const entry = getStory(story)
      assert.ok(entry.places.includes(place) && entry.people.includes(journey.person) &&
        entry.period === journey.period, `${journey.id} 第 ${stopIndex + 1} 站与故事不符`)
      index.get(place).visits.push({ journey: journey.id, stopIndex, story })
    })
  }
  return Array.from(index.values(), place => ({
    ...place, periods: [...place.periods], people: [...place.people], stories: [...place.stories],
  }))
}

async function exportAtlas() {
  // Explicit inputs only: the user's local scripture and indexes are never assets.
  const file = 'maps/relief.webp'
  const regions = 'maps/regions.json'
  const routes = 'maps/routes.json'
  const { width, height } = await sharp(await readFile(new URL(file, data))).metadata()
  const map = {
    file, regions, routes, width, height, credit: 'Natural Earth',
    projection: 'equirectangular', bounds: { west: 0, east: 65, north: 53, south: 10 },
  }
  const { periods, people, stories, journeys } = atlas
  validateStudyLinks()
  validateContextLinks()
  const places = indexPlaces(map, notes)
  // A single story can cite more than one book or several disjoint verse ranges.
  const references = stories.flatMap(story => {
    const ranges = passages(story.ref)
    assert.ok(ranges.length, `无法解析经节：${story.id} ${story.ref}`)
    return ranges.map(range => ({ ...range, story: story.id }))
  })
  const game = {
    version: 1, map, attribution, periods, people, stories, journeys, places, books, references,
    lessons, glossary, bookGuides, family, modern, modernBorders, world, topics,
  }
  await mkdir(new URL('maps/', project), { recursive: true })
  for (const asset of [file, regions, routes]) {
    await copyFile(new URL(asset, data), new URL(asset, project))
  }
  await writeFile(new URL('atlas.json', project), JSON.stringify(game, null, 2) + '\n')
  console.log(`Godot / atlas: ${places.length} 个地点，${stories.length} 则故事，${journeys.length} 条行程`)
}

await exportAtlas()
const png = await image.png({ palette: true, quality: 95 }).toBuffer()
await writeFile(new URL(map.file, project), png)
await writeFile(new URL('voyage.json', project), JSON.stringify(voyage, null, 2) + '\n')
console.log(`Godot / ${id}: ${stops.map(stop => stop.name).join(' → ')}`)
