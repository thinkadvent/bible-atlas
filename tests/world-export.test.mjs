import assert from 'node:assert/strict'
import { test } from 'node:test'
import topics from '../data/topics.json' with { type: 'json' }
import game from '../godot/atlas.json' with { type: 'json' }

test('Godot 专题保持原 ID、次序与故事引用，仅导出已约定的资料表', () => {
  assert.equal(game.version, 1)
  assert.deepEqual(Object.keys(game).sort(), [
    'version', 'map', 'attribution', 'periods', 'people', 'stories', 'journeys', 'places',
    'books', 'references', 'lessons', 'glossary', 'bookGuides', 'family', 'modern',
    'modernBorders', 'world', 'topics',
  ].sort())
  assert.deepEqual(game.topics, topics, '专题已变更，请重新运行 npm run export:godot')
  const stories = new Set(game.stories.map(s => s.id))
  assert.equal(new Set(topics.map(t => t.id)).size, topics.length)
  for (const topic of game.topics) {
    assert.deepEqual(Object.keys(topic).sort(), ['id', 'stories', 'summary', 'title'])
    assert.ok(topic.id.trim() && topic.title.trim() && topic.summary.trim())
    assert.ok(Array.isArray(topic.stories) && topic.stories.length)
    for (const story of topic.stories) assert.ok(stories.has(story), `${topic.id} / ${story}`)
  }
})
