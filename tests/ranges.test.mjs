import assert from 'node:assert/strict'
import { registerHooks } from 'node:module'
import test from 'node:test'
import atlas from '../data/atlas.json' with { type: 'json' }
import placeMentions from '../data/place-mentions.json' with { type: 'json' }
import counts from '../data/verse-counts.json' with { type: 'json' }
import { books, matchesRef, parseQuery, passages, verseCount } from '../src/atlas/references.ts'

// Load the same directory, family and search modules as Vite, without building
// the site. Only their relative imports need extension and JSON type inference.
const hooks = registerHooks({
  resolve(specifier, context, next) {
    if (context.parentURL?.endsWith('.ts') && specifier.startsWith('.')) {
      if (specifier.endsWith('.json')) return { ...next(specifier), importAttributes: { type: 'json' } }
      if (!specifier.endsWith('.ts')) return next(`${specifier}.ts`)
    }
    return next(specifier)
  },
})
const { selectionTitle, storiesFor } = await import('../src/atlas/catalog.ts')
const { mentionedPeople, mentionedPlaces } = await import('../src/atlas/compare.ts')
const { searchAtlas } = await import('../src/atlas/library/search.ts')
hooks.deregister()

const ids = rows => rows.map(row => row.id)
const acts = { book: 'acts', chapter: 16, verse: 11, through: 15 }
const landings = ['troas-vision', 'samothrace-sailing', 'neapolis-landfall', 'lydia-riverside']

test('和合本 66 卷 1189 章逐章对应公版索引，首末节有效、下一节越界', () => {
  const canon = books.filter(book => book.testament !== '历史背景')
  assert.equal(canon.length, 66)
  assert.deepEqual(Object.keys(counts).sort(), ids(books).sort())
  const totals = { 旧约: 0, 新约: 0 }
  let chapters = 0
  for (const book of canon) {
    assert.equal(counts[book.id].length, book.chapters)
    for (let chapter = 1; chapter <= book.chapters; chapter++) {
      const key = `${book.id}:${chapter}`
      const last = verseCount(book.id, chapter)
      assert.ok(Number.isInteger(last) && last > 0, key)
      chapters++
      totals[book.testament] += last
      const ref = `${book.short}${chapter}:`
      assert.deepEqual(parseQuery(`${ref}1-${last}`), { book: book.id, chapter, verse: 1, through: last })
      assert.deepEqual(parseQuery(ref + last), { book: book.id, chapter, verse: last })
      assert.equal(parseQuery(ref + (last + 1)), undefined, key)
      assert.equal(parseQuery(`${ref}1-${last + 1}`), undefined, key)
      assert.deepEqual(passages(ref + (last + 1)), [], key)
    }
    assert.equal(verseCount(book.id, book.chapters + 1), 0)
  }
  assert.equal(chapters, 1189)
  assert.deepEqual(totals, { 旧约: 23145, 新约: 7958 })
})

test('末节号随版本，历史背景单列，非法书卷或章号返回 0', () => {
  assert.equal(verseCount('john', 7), 52)
  assert.equal(verseCount('3-john', 1), 15)
  assert.equal(verseCount('revelation', 12), 18)
  assert.equal(verseCount('诗篇', 119), 176)
  assert.equal(verseCount('Acts', 16), 40)
  for (const book of ['', 'unknown', 'constructor', '__proto__', null]) assert.equal(verseCount(book, 1), 0)
  for (const n of [-1, 0, 1.5, 29, NaN, Infinity, '1']) assert.equal(verseCount('acts', n), 0)
  assert.equal(counts['1-maccabees'].length, 16)
  assert.equal(counts['1-maccabees'].reduce((sum, n) => sum + n, 0), 924)
  assert.equal(verseCount('1-maccabees', 12), 53)
  assert.equal(parseQuery('玛上12:54'), undefined)
  assert.deepEqual(ids(storiesFor(parseQuery('马加比一书4:35–36'))), [
    'maccabees-beth-zur', 'temple-rededicated',
  ])
})

test('合节的末号与脚注占位可查，不移动后续节号', () => {
  assert.equal(verseCount('deuteronomy', 13), 18)
  assert.deepEqual(parseQuery('申13:17-18'), { book: 'deuteronomy', chapter: 13, verse: 17, through: 18 })
  assert.deepEqual(parseQuery('徒15:34'), { book: 'acts', chapter: 15, verse: 34 })
  assert.deepEqual(ids(mentionedPeople(parseQuery('徒15:34'))), [])
  assert.ok(ids(mentionedPeople(parseQuery('徒15:32'))).includes('silas'))
})

test('地名索引仅含合法卷章、节号和已知地点 ID，不从关联故事推定提及', () => {
  const places = new Set(ids(atlas.places))
  for (const [key, verses] of Object.entries(placeMentions)) {
    const [book, chapter] = key.split(':')
    assert.equal(key, `${book}:${Number(chapter)}`)
    assert.ok(Object.hasOwn(counts, book) && Object.keys(verses).length)
    for (const [verse, points] of Object.entries(verses)) {
      assert.ok(/^[1-9]\d*$/.test(verse) && +verse <= verseCount(book, +chapter), key)
      assert.ok(Array.isArray(points) && points.length > 0)
      assert.equal(points.length, new Set(points).size)
      for (const id of points) assert.ok(places.has(id), `${key}:${verse}`)
    }
  }
  assert.deepEqual(mentionedPlaces(acts), ['troas', 'samothrace', 'neapolis', 'philippi', 'thyatira'])
  assert.deepEqual(mentionedPlaces(parseQuery('徒16:14')), ['thyatira'])
  assert.deepEqual(mentionedPlaces(parseQuery('启1:11')),
    ['ephesus', 'smyrna', 'pergamum', 'thyatira', 'sardis', 'philadelphia', 'laodicea'])
  assert.deepEqual(mentionedPlaces(parseQuery('创1')), [])
  assert.deepEqual(mentionedPlaces({ ...acts, through: 41 }), [])
})

test('同章闭区间接受全角、繁简、中文数字与常见分隔符，旧查询不多出字段', () => {
  for (const input of [
    '徒16:11-15', 'ＡＣＴＳ　１６：１１－１５', '徒16:11–15', '徒16：11～15',
    '使徒行传第十六章第十一至十五节', '《使徒行傳》第十六章第十一節到第十五節',
    '徒16章：11节—15节', '使徒传16:11~15', '徒十六章十一至十五',
  ]) assert.deepEqual(parseQuery(input), acts, input)
  assert.equal(selectionTitle(acts), '使徒行传 16:11–15')
  assert.deepEqual(parseQuery(selectionTitle(acts)), acts)
  assert.deepEqual(parseQuery('徒16:11'), { book: 'acts', chapter: 16, verse: 11 })
  assert.equal(selectionTitle(parseQuery('徒16:11')), '使徒行传 16:11')
  assert.equal(selectionTitle(parseQuery('徒16')), '使徒行传 16 章')
  assert.equal(selectionTitle(parseQuery('徒')), '使徒行传')
  assert.deepEqual(parseQuery('约三章十六至十八节'), { book: 'john', chapter: 3, verse: 16, through: 18 })
  assert.deepEqual(parseQuery('约三1:14-15'), { book: '3-john', chapter: 1, verse: 14, through: 15 })
  assert.deepEqual(parseQuery('诗第一百一十九篇一百七十五至一百七十六节'),
    { book: 'psalms', chapter: 119, verse: 175, through: 176 })
})

test('不吞掉无效后缀、倒序、空端点、跨章、多段或越界节号', () => {
  for (const input of [
    '徒16:15-11', '徒16:11-', '徒16:-11', '徒16:11--15', '徒16:11-15-16', '徒16:11-15a',
    '徒16:11-15.5', '徒16:11-17:2', '徒16:11；16:15', '徒16:0-15', '徒16:11-41',
    '徒16:41', '徒16:11-0', '徒16-17', '徒16章11节至第节', '约7:53', '诗119:175–177',
    '徒16:《11》–15', '1至john1:1', '徒1六:一1-1五', '诗一百零篇',
  ]) assert.equal(parseQuery(input), undefined, input)
  assert.deepEqual(passages('徒16:11–15；16:39–41'), [])
  for (const change of [
    { through: 10 }, { through: 41 }, { through: 11.5 }, { chapter: undefined },
    { verse: 0 }, { verse: undefined }, { verse: NaN },
  ]) {
    const selection = { ...acts, ...change }
    assert.deepEqual(storiesFor(selection), [])
    assert.deepEqual(mentionedPeople(selection), [])
  }
})

test('故事分别按各段求交，边界相接命中，空隙不命中，多次相交不重复', () => {
  assert.deepEqual(ids(storiesFor(acts)), landings)
  assert.deepEqual(ids(storiesFor(parseQuery('徒16:12'))), ['neapolis-landfall', 'lydia-riverside'])
  assert.deepEqual(ids(storiesFor(parseQuery('徒16:15-16'))), ['lydia-riverside', 'philippi-prison'])
  const ref = '可4:1；4:35–41；徒16:11–15'
  for (const input of ['可4:1-2', '可4:34-35', '徒16:10-11', '徒16:15-16']) assert.ok(matchesRef(ref, input))
  for (const input of ['可4:2-34', '徒16:16-40', '徒4:1-2', '可16:11-15']) assert.ok(!matchesRef(ref, input))
  assert.deepEqual(storiesFor(parseQuery('可4:2-34')), [])
  assert.deepEqual(ids(storiesFor(parseQuery('可4:1-41'))), ['calming-the-storm'])
})

test('经节人名仅取显式提及，按节序去重，不从故事推断或补入前后节', () => {
  assert.deepEqual(ids(mentionedPeople(acts)), ['lydia', 'paul'])
  assert.deepEqual(mentionedPeople(parseQuery('徒16:11-13')), [])
  assert.deepEqual(ids(mentionedPeople(parseQuery('徒16:14-14'))), ['lydia', 'paul'])
  assert.deepEqual(ids(mentionedPeople(parseQuery('徒16:15-19'))), ['paul', 'jesus', 'silas'])
  assert.deepEqual(ids(mentionedPeople(parseQuery('徒16:40'))), ['lydia'])
  assert.deepEqual(ids(mentionedPeople(parseQuery('徒16'))), ['paul', 'timothy', 'jesus', 'lydia', 'silas'])
  assert.deepEqual(mentionedPeople(parseQuery('徒')), [])
})

test('全部和故事共用范围，人物与家谱按 ID 分组，非法经节不回退到出处子串', () => {
  const search = input => searchAtlas('全部', input, '', [])
  const { passage, groups } = search('徒16:11–15')
  assert.deepEqual(passage, acts)
  assert.deepEqual(ids(groups.stories), landings)
  assert.deepEqual(ids(groups.people), ['lydia', 'paul'])
  assert.deepEqual(groups.family, [])
  assert.deepEqual(ids(searchAtlas('故事', '徒16:11-15', 'paul', []).groups.stories), landings)
  assert.deepEqual(searchAtlas('故事', '徒16:11-15', 'origins', []).groups.stories, [])
  const genealogy = search('太1:3-5').groups
  assert.deepEqual(ids(genealogy.people), ['boaz', 'rahab', 'ruth'])
  assert.deepEqual([...ids(genealogy.people), ...ids(genealogy.family)].sort(),
    ids(mentionedPeople(parseQuery('太1:3-5'))).sort())
  assert.ok(ids(search('约翰').groups.people).includes('john'))
  for (const input of ['使徒行传16:11–1', '使徒行传16：', '徒16:40-41']) {
    assert.equal(search(input).passage, undefined)
    assert.deepEqual(search(input).groups.stories, [])
  }
})

test('切换人物、地点类别仍识别经节，地点保留提及和故事关联的区别', () => {
  const find = category => searchAtlas(category, '徒１６：１４', '', [])
  const all = find('全部')
  const places = find('地点')
  assert.deepEqual(places.indexedPlaces, ['thyatira'])
  assert.deepEqual(ids(places.groups.places), ['thyatira', 'philippi'])
  assert.deepEqual(places.groups.places, all.groups.places)
  assert.deepEqual(places.groups.people, [])
  assert.deepEqual(places.groups.stories, [])
  assert.deepEqual(find('人物').groups.people, all.groups.people)
  assert.deepEqual(find('人物').groups.places, [])
  assert.deepEqual(find('故事').groups.stories, all.groups.stories)
  assert.deepEqual(find('故事').groups.places, [])
  assert.equal(searchAtlas('地点', '', '', []).groups.places.length, atlas.places.length)
})

test('同一地名可独立查旅程和专题，搜索也能直达专题', () => {
  const search = (category, name) => searchAtlas(category, name, '', []).groups
  const journeys = search('旅程', '路斯')
  assert.ok(ids(journeys.journeys).includes('abraham'))
  assert.deepEqual(journeys.topics, [])
  const themes = search('专题', 'Ｂｅｔｈｅｌ')
  assert.ok(ids(themes.topics).includes('wells'))
  assert.deepEqual(themes.journeys, [])
  assert.deepEqual(ids(search('全部', '七教会').topics), ['seven-churches'])
  assert.equal(search('旅程', '').journeys.length, atlas.journeys.length)
  assert.equal(search('专题', '').topics.length, 11)
})

test('标记按卷、章及重叠节段检索，排除纯笔记和相邻范围', () => {
  const entries = ['徒', '徒16', '徒16:14', '徒16:11–15', '徒16:16', '徒17', '路16:14'].map(ref => ({
    target: { kind: 'passage', selection: parseQuery(ref) }, saved: true, note: '个人笔记',
  }))
  entries.push({ ...entries[2], saved: false })
  const marks = query => searchAtlas('全部', query, '', [], entries).groups.marks
  assert.equal(marks('使徒行传').length, 6)
  assert.equal(marks('徒16').length, 4)
  assert.deepEqual(ids(marks('徒16:14-15')), ['使徒行传 16:14', '使徒行传 16:11–15'])
  assert.deepEqual(ids(marks('徒16:15-16')), ['使徒行传 16:11–15', '使徒行传 16:16'])
  assert.deepEqual(marks('徒16:41'), [])
  assert.ok(!JSON.stringify(marks('徒')).includes('个人笔记'))
})

test('约柜检索分三种场景，地点类别不把城镇名当成器物名', () => {
  const ark = searchAtlas('全部', '约柜', '', []).groups.objects
  assert.deepEqual(ark.slice(0, 3).map(row => row.id), ['ark-in-temple', 'ark-from-shiloh', 'ark-in-tabernacle'])
  assert.deepEqual(searchAtlas('地点', '约柜', '', []).groups.objects.map(row => row.id), ark.map(row => row.id))
  assert.deepEqual(searchAtlas('人物', '约柜', '', []).groups.objects, [])
  assert.equal(searchAtlas('全部', '耶路撒冷', '', []).placeFirst, true)
  assert.ok(searchAtlas('全部', '耶路撒冷', '', []).groups.objects.every(row => row.place === 'jerusalem'))
  assert.ok(searchAtlas('全部', '列王纪上 8:1–9', '', []).groups.objects.some(row => row.id === 'ark-in-temple'))
  assert.deepEqual(searchAtlas('全部', '使徒行传16:11–1', '', []).groups.objects, [])
})

