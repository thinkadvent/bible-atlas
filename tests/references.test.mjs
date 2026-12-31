import assert from 'node:assert/strict'
import test from 'node:test'
import atlas from '../data/atlas.json' with { type: 'json' }
import { books, matchesRef, parseQuery, passages } from '../src/atlas/references.ts'

test('和合本按卷排列，旧约 929 章、新约 260 章，历史背景另计', () => {
  const old = '创 出 利 民 申 书 士 得 撒上 撒下 王上 王下 代上 代下 拉 尼 斯 伯 诗 箴 传 歌 赛 耶 哀 结 但 何 珥 摩 俄 拿 弥 鸿 哈 番 该 亚 玛'
  const modern = '太 可 路 约 徒 罗 林前 林后 加 弗 腓 西 帖前 帖后 提前 提后 多 门 来 雅 彼前 彼后 约壹 约贰 约叁 犹 启'
  assert.equal(books.length, 67)
  assert.equal(new Set(books.map(b => b.id)).size, books.length)
  for (const [testament, series, expected] of [['旧约', old, 929], ['新约', modern, 260]]) {
    const volumes = books.filter(b => b.testament === testament)
    assert.equal(volumes.map(b => b.short).join(' '), series)
    assert.equal(volumes.reduce((total, b) => total + b.chapters, 0), expected)
  }
  assert.deepEqual(books.map(b => b.chapters), [
    50, 40, 27, 36, 34, 24, 21, 4, 31, 24, 22, 25, 29, 36, 10, 13, 10,
    42, 150, 31, 12, 8, 66, 52, 5, 48, 12, 14, 3, 9, 1, 4, 7, 3, 3, 3, 2, 14, 4,
    28, 16, 24, 21, 28, 16, 16, 13, 6, 6, 4, 4, 5, 3, 6, 4, 3, 1, 13, 5, 5, 3, 5, 1, 1, 1, 22,
    16,
  ])
  assert.equal(books.at(-1).testament, '历史背景')
  assert.equal(books.at(-1).name, '马加比一书')
})

test('逐卷校验所有书名、简称、别名与章号边界', () => {
  for (const { id, name, short, aliases, chapters } of books) {
    for (const title of [id, name, short, ...aliases]) {
      assert.deepEqual(parseQuery(title), { book: id }, title)
      assert.deepEqual(parseQuery(`${title} ${chapters}:1`), { book: id, chapter: chapters, verse: 1 }, title)
    }
    assert.equal(parseQuery(`${name}${chapters + 1}`), undefined, name)
  }
})

test('全角标点、中文章节、篇名和相似书名', () => {
  for (const query of ['创12:3', '《创世记》 第十二章第三节', '創１２：３', 'GEN 12:3']) {
    assert.deepEqual(parseQuery(query), { book: 'genesis', chapter: 12, verse: 3 })
  }
  assert.deepEqual(parseQuery('徒十六章13节'), { book: 'acts', chapter: 16, verse: 13 })
  assert.deepEqual(parseQuery('徒第十六章'), { book: 'acts', chapter: 16 })
  assert.deepEqual(parseQuery('诗篇第一百一十九篇一百七十六节'), { book: 'psalms', chapter: 119, verse: 176 })
  assert.deepEqual(parseQuery('约二十章'), { book: 'john', chapter: 20 })
  assert.deepEqual(parseQuery('约一章1节'), { book: 'john', chapter: 1, verse: 1 })
  assert.deepEqual(parseQuery('约一1:1'), { book: '1-john', chapter: 1, verse: 1 })
  assert.deepEqual(parseQuery('创12:3-5'), { book: 'genesis', chapter: 12, verse: 3, through: 5 })
  for (const query of ['', '12:3', '创0', '路加福音3:', '创12:0', '创12:5-3', '创12:3-21', '徒16章13节外', '亚伯拉罕']) {
    assert.equal(parseQuery(query), undefined, query)
  }
})

test('多书、多段、单节与省略书名', () => {
  const ref = '民数记 13:17–33；14:1–10；申命记 1:19–25'
  assert.deepEqual(passages(ref), [
    { book: 'numbers', chapter: 13, from: 17, to: 33 },
    { book: 'numbers', chapter: 14, from: 1, to: 10 },
    { book: 'deuteronomy', chapter: 1, from: 19, to: 25 },
  ])
  assert.equal(matchesRef(ref, '申命记'), true)
  assert.equal(matchesRef(ref, '民1:19'), false)
  assert.equal(matchesRef(ref, '申14'), false)
  assert.equal(matchesRef('可４：１；４：３５－４１', '可4:2'), false)
  assert.equal(matchesRef('使徒行传 16:12–15', '徒16:12'), true)
  assert.equal(matchesRef('创世记 12:8', '创12'), true)
  assert.equal(matchesRef('创世记 12:8', '创1'), false)
  for (const ref of ['12:1', '创12:7–3', '徒29:1', '徒1:0', '未知 12:1']) {
    assert.deepEqual(passages(ref), [], ref)
  }
})

test('每一则故事的全部经文段落均能按原文还原并精确定位', () => {
  assert.ok(atlas.stories.length > 0)
  for (const { id, ref } of atlas.stories) {
    const ranges = passages(ref)
    assert.equal(ranges.length, ref.split('；').length, id)
    const restored = ranges.map(({ book, chapter, from, to }, i) => {
      const { name, short } = books.find(b => b.id === book)
      assert.equal(matchesRef(ref, short + chapter), true, id)
      for (const verse of [from, to, from - 1, to + 1]) {
        const included = ranges.some(r => r.book === book && r.chapter === chapter && r.from <= verse && verse <= r.to)
        assert.equal(matchesRef(ref, `${short}${chapter}:${verse}`), included, id)
      }
      const title = ranges[i - 1]?.book === book ? '' : `${name} `
      return `${title}${chapter}:${from}${to === from ? '' : `–${to}`}`
    })
    assert.equal(restored.join('；'), ref, id)
  }
})
