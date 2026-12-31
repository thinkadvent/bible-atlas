import assert from "node:assert/strict";
import test from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import lessons from "../data/lessons.json" with { type: "json" };
import { createReaderModel } from "../src/atlas/reader/model.ts";
import { objectRecords } from "../src/atlas/objects.ts";

// Exercise the real stories and stop order without importing React or Vite.
const byId = (rows) => Object.fromEntries(rows.map((row) => [row.id, row]));
const { journeys, stories } = atlas;
const journeyById = byId(journeys);
const storyById = byId(stories);
const { initial, reduce, view } = createReaderModel(
  {
    journeys,
    stories,
    journeyById,
    storyById,
    periodById: byId(atlas.periods),
    placeById: byId(atlas.places),
    journeysForStory: (id) =>
      journeys.filter((j) => j.stops.some((s) => s.story === id)),
    related: (id) => stories.filter((s) => s.places.includes(id)),
    unique: (ids) => [...new Set(ids)],
  },
  new Set(["abraham", "naomi", "david", "noah"]),
);
const run = (...actions) => actions.reduce(reduce, initial);
const period = (id) => ({ type: "period", id });
const select = (index) => ({ type: "select", index });
const toggle = { type: "toggle" };
const tick = { type: "tick" };
const overview = { type: "overview" };
const passage = {
  type: "passage",
  title: "使徒行传 16:12",
  passage: { book: "acts", chapter: 16, verse: 12 },
  mentions: ["philippi"],
  background: "church",
  rows: [storyById["neapolis-landfall"], storyById["lydia-riverside"]],
};

test("首页和时期默认旅程；王国图幅与锁定视野保留取景", () => {
  assert.equal(view(initial).bookId, "abraham");
  assert.equal(view(initial).here.id, "ur");
  assert.equal(view(run(period("paul"))).trip.id, "paul-1");
  const united = run(period("united"));
  const divided = reduce(united, period("divided"));
  assert.equal(view(united).trip, undefined);
  assert.equal(view(divided).trip, undefined);
  assert.equal(view(divided).reset, view(united).reset);
  const locked = reduce(divided, { type: "locked", value: true });
  const home = view(reduce(locked, period("patriarchs")));
  assert.equal(home.reset, view(divided).reset);
  assert.equal(home.trip.id, "abraham");
  assert.equal(home.detail, false);
  const origins = view(run(period("origins"), toggle));
  assert.equal(origins.trip, undefined);
  assert.equal(origins.story.id, "ark-rests");
  assert.equal(origins.playing, true);
  assert.equal(origins.rows.length, 6);
  const standalone = view(run({ ...passage, rows: [passage.rows[0]] }, toggle));
  assert.equal(standalone.playing, false);
});

test("经节提及与故事地点可同图对照，点开故事只突出关联地点", () => {
  const open = run(select(3), {
    ...passage, title: "使徒行传 16:14",
    passage: { book: "acts", chapter: 16, verse: 14 },
    mentions: ["thyatira"], rows: [storyById["lydia-riverside"]],
  });
  const panel = view(open);
  assert.equal(panel.trip, undefined);
  assert.deepEqual(
    panel.points.map((p) => p.id),
    ["philippi", "thyatira"],
  );
  const detail = reduce(open, select(0));
  assert.deepEqual(view(detail).points.map((p) => p.id), ["philippi"]);
  assert.deepEqual(view(reduce(detail, overview)).points, panel.points);
});

test("只有地名索引的经节不制造故事、路线或站次", () => {
  const page = run(select(3), {
    type: "passage", title: "创世记 10:11",
    passage: { book: "genesis", chapter: 10, verse: 11 },
    mentions: ["nineveh"], rows: [], background: "origins",
  });
  assert.equal(view(page).story, undefined);
  assert.equal(view(page).trip, undefined);
  assert.equal(view(page).period, "origins");
  assert.deepEqual(view(page).points.map((p) => p.id), ["nineveh"]);
  assert.equal(reduce(page, toggle), page);
  assert.equal(reduce(page, select(0)), page);
  assert.equal(view(reduce(page, period("paul"))).trip.id, "paul-1");
});

test("历史演变切到末幅即停，手动选幅不继续播放，也不绘制跨时期旅程", () => {
  const rows = atlas.periods.map((p) => stories.find((s) => s.period === p.id));
  const play = { type: "history", rows, at: rows.length - 2 };
  const last = view(run(play, tick, tick));
  assert.equal(last.history, true);
  assert.equal(last.trip, undefined);
  assert.equal(last.period, "paul");
  assert.equal(last.playing, false);
  const paused = view(run(play, select(2), tick));
  assert.equal(paused.period, "exodus");
  assert.equal(paused.playing, false);
  assert.equal(view(run(play, select(2), overview)).history, false);
});

test("逐站保留行程顺序与回访，按故事 ID 跳转不依赖对象引用", () => {
  for (const trip of journeys) {
    for (const [at, stop] of trip.stops.entries()) {
      const page = view(run({ type: "journey", trip, at, show: true }));
      assert.equal(page.marker, at);
      assert.equal(page.points.length, trip.stops.length);
      assert.equal(page.here.id, stop.place);
      assert.equal(page.bookId, stop.story);
      const story = { ...storyById[stop.story] };
      const linked = view(run({ type: "story", story, match: trip }));
      assert.equal(linked.current, at);
      assert.equal(linked.trip, trip);
    }
  }
  const back = view(run(period("judges"), select(2), select(1)));
  assert.equal(back.here.id, "moab");
  assert.equal(back.familyFocus, "naomi");
});

test("经节命中旅程故事仍只显示散点，返回章节保留高亮与入口", () => {
  const story = { ...passage.rows[1] };
  const detail = run({ ...passage, story });
  assert.equal(view(detail).trip, undefined);
  assert.equal(view(detail).bookId, story.id);
  assert.deepEqual(
    view(detail).points.map((p) => p.id),
    ["philippi"],
  );
  const chapter = view(reduce(detail, overview));
  assert.deepEqual(chapter.collection.passage, passage.passage);
  assert.equal(chapter.heading, passage.title);
  assert.equal(chapter.bookId, undefined);
  assert.deepEqual(
    chapter.points.map((p) => p.id),
    ["neapolis", "philippi"],
  );
  assert.equal(chapter.marker, 1);
});

test("跨时期书卷、地点跟随当前故事；定位地点优先于首个关联地名", () => {
  const book = {
    type: "passage",
    title: "创世记",
    passage: { book: "genesis" },
    mentions: [],
    background: "origins",
    rows: [storyById["ark-rests"], storyById["leaving-ur"]],
  };
  assert.equal(view(run(book)).active.id, "origins");
  assert.equal(view(run(book, toggle, tick)).active.id, "patriarchs");
  const place = run({ type: "locate", id: "jerusalem" });
  const index = view(place).rows.findIndex((s) => s.id === "amos-2");
  const page = view(reduce(place, select(index)));
  assert.equal(page.period, "divided");
  assert.equal(page.here.id, "jerusalem");
  assert.deepEqual(
    page.points.map((p) => p.id),
    ["jerusalem"],
  );
  const next = view(reduce(place, period("paul")));
  assert.equal(next.collection, undefined);
  assert.equal(next.trip.id, "paul-1");
});

test("建筑器物只定位记载的城镇，逐条使用本时期与核准故事，不扩为旅程", () => {
  for (const record of objectRecords) {
    const action = { type: "locate", id: record.place, record };
    if (!record.place) {
      assert.equal(reduce(initial, { ...action, id: "shiloh" }), initial);
      continue;
    }
    const page = run(select(4), action);
    const map = view(page);
    assert.equal(map.detail, false);
    assert.equal(map.period, record.period);
    assert.equal(map.trip, undefined);
    assert.deepEqual(map.points.map((p) => p.id), [record.place]);
    assert.deepEqual(map.rows.map((s) => s.id), record.story ? [record.story] : []);
    assert.equal(reduce(page, toggle), page);
    if (!record.story) {
      assert.equal(reduce(page, select(0)), page);
      assert.equal(reduce(initial, { ...action, showStory: true }), initial);
    } else {
      const story = view(run({ ...action, showStory: true }));
      assert.equal(story.detail, true);
      assert.equal(story.story.id, record.story);
      assert.deepEqual(story.points, map.points);
    }
  }
  const record = objectRecords.find((row) => row.id === "ark-in-temple");
  assert.equal(reduce(initial, { type: "locate", id: "shiloh", record }), initial);
});

test("未定位的故事不借用上一站地点，也不伪造活动标记", () => {
  const story = { ...storyById["habakkuk-2"] };
  const page = view(run(select(3), { type: "story", story }));
  assert.equal(page.story.id, story.id);
  assert.equal(page.detail, true);
  assert.equal(page.here, undefined);
  assert.deepEqual(page.points, []);
  assert.equal(page.marker, -1);
  assert.equal(page.familyFocus, "abraham");
});

test("到末站立即停，重新播放从首站开始，手动操作取消未到的计时", () => {
  const end = run(period("judges"), toggle, tick, tick);
  assert.equal(view(end).current, 2);
  assert.equal(view(end).playing, false);
  assert.equal(view(end).detail, true);
  assert.equal(reduce(end, tick), end);
  const replay = view(reduce(end, toggle));
  assert.equal(replay.current, 0);
  assert.equal(replay.playing, true);
  for (const action of [
    select(1),
    toggle,
    { type: "pause" },
    overview,
    { type: "hidden", value: true },
  ]) {
    const stopped = run(toggle, action);
    assert.equal(view(stopped).playing, false);
    assert.equal(reduce(stopped, tick), stopped);
  }
  const hidden = run(toggle, { type: "hidden", value: true });
  assert.equal(view(hidden).hidden, true);
  assert.equal(view(reduce(hidden, select(1))).hidden, false);
});

test("导览与播放互斥，跨步骤和小测后回到原章节详情，不恢复播放", () => {
  const lesson = lessons.find((l) => l.id === "united");
  const begin = (step) => ({ type: "begin", lesson, step });
  const studying = run(passage, toggle, begin(0));
  const first = view(studying);
  assert.equal(first.playing, false);
  assert.equal(first.period, lesson.id);
  assert.equal(first.points[first.marker].id, "engedi");
  assert.equal(first.familyFocus, "david");
  for (const action of [select(1), toggle, tick, overview]) {
    assert.equal(reduce(studying, action), studying);
  }
  const quiz = reduce(studying, begin(lesson.steps.length));
  assert.equal(view(quiz).marker, -1);
  const returned = view(reduce(quiz, { type: "leaveStudy" }));
  assert.equal(returned.reader, undefined);
  assert.equal(returned.collection.passage, passage.passage);
  assert.equal(returned.story.id, passage.rows[0].id);
  assert.equal(returned.detail, true);
  assert.equal(returned.playing, false);
  assert.equal(view(run(begin(0), { type: "leaveStudy" })).detail, false);
  assert.equal(view(reduce(studying, period("exodus"))).reader, undefined);
});

test("从回访站进入导览，切换课次后退出保留站序和古今对照", () => {
  const page = view(
    run(
      period("judges"),
      select(2),
      { type: "compare", value: true },
      { type: "begin", lesson: lessons[0], step: 0 },
      { type: "begin", lesson: lessons[1], step: 1 },
      { type: "hidden", value: true },
      { type: "leaveStudy" },
    ),
  );
  assert.equal(page.detail, true);
  assert.equal(page.trip.id, "naomi");
  assert.equal(page.marker, 2);
  assert.equal(page.story.id, "ruth-gleans");
  assert.equal(page.hidden, false);
  assert.equal(page.compare, true);
});

test("越界站次、空章节与失效跳转保留可读页面", () => {
  for (const action of [
    select(-1),
    select(view(initial).rows.length),
    { type: "journey", trip: journeyById.naomi, at: 9, show: true },
    { ...passage, rows: [], mentions: [] },
    { ...passage, story: storyById["ark-rests"] },
    { type: "begin", lesson: lessons[0], step: -1 },
    { type: "locate", id: "unknown" },
    period("unknown"),
  ]) {
    assert.equal(reduce(initial, action), initial);
  }
});
