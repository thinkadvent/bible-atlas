import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { test } from "node:test";
import atlas from "../data/atlas.json" with { type: "json" };
import topics from "../data/topics.json" with { type: "json" };
import { audit } from "../src/editor/validation.ts";

function sample(edit) {
  const input = structuredClone(atlas);
  edit(input);
  return audit(input);
}

function issue(issues, path, severity = "error") {
  const found = issues.find((entry) => entry.path === path && entry.severity === severity);
  assert.ok(found?.message, `${severity} ${path} 未报告：${JSON.stringify(issues)}`);
  return found;
}

test("现有图集通过：同名人物、跨表同 ID、空关联与回访均保留，不修改资料", () => {
  const input = structuredClone(atlas);
  assert.deepEqual(audit(input), []);
  assert.deepEqual(input, atlas);
  input.stories.reverse();
  input.people.reverse();
  assert.deepEqual(audit(input), []);
});

test("根、各表、行、字段与站次均按源格式报错，不把游戏副本当作源图集", () => {
  for (const value of [null, undefined, true, 3, "{}", [], () => {}]) issue(audit(value), "$");
  issue(audit({}), "version");
  issue(sample((a) => { a.version = 2; }), "version");
  const issues = sample((a) => {
    a.periods = [];
    a.people[0] = null;
    delete a.places[0].source;
    a.places[1].visits = [];
    a.stories[0].people = "noah";
    a.stories[1].places = [42];
    a.stories[2].title = "　";
    a.journeys[0].stops[0] = null;
    a.journeys[1].stops = {};
  });
  for (const path of ["periods", "people[0]", "places[0].source", "places[1].visits",
    "stories[0].people", "stories[1].places[0]", "stories[2].title",
    "journeys[0].stops[0]", "journeys[1].stops"]) issue(issues, path);
});

test("不执行输入中的读取器、强制转换或脚本文本；异常对象不使调用者崩溃", () => {
  let called = false;
  const issues = sample((a) => {
    Object.defineProperty(a.stories[0], "ref", { get() { called = true; return "创 1:1"; } });
    a.stories[1].id = { toString() { called = true; return "x"; } };
    a.people[0].aliases.forEach = () => { called = true; };
    a.stories[2].summary = "<script>throw Error()</script>";
  });
  issue(issues, "stories[0].ref");
  issue(issues, "stories[1].id");
  issue(issues, "people[0].aliases");
  assert.equal(called, false);
  const { proxy, revoke } = Proxy.revocable({}, {});
  revoke();
  issue(audit(proxy), "$");
});

test("未填标题、摘要和出处时也校验新故事 ID，故事和旅程不能共用书签", () => {
  for (const id of ["Bad ID", "1new", "a--b", "__proto__", "constructor",
    atlas.stories[0].id, atlas.journeys[0].id]) {
    const issues = sample((a) => {
      a.places[0].lon = NaN;
      a.stories.push({ id, title: "", summary: "", ref: "", period: "origins", places: [], people: [] });
    });
    issue(issues, `stories[${atlas.stories.length}].id`);
    issue(issues, `stories[${atlas.stories.length}].title`);
    issue(issues, "places[0].lon");
  }
});

test("新增故事可无人物和地点，复用多卷多段解析，只提醒核实史料", () => {
  const issues = sample((a) => {
    a.stories.unshift({
      id: "added-story", title: "自写导读", summary: "摘要示例", period: "exodus",
      ref: "民数记 13:17–33；14:1–10；申命记 1:19–25", places: [], people: [],
    });
  });
  assert.equal(issues.some((entry) => entry.severity === "error"), false);
  issue(issues, "stories[0].ref", "warning");
});

test("出处检查章号、节段方向和每段；同人别名不能与本名或其他别名重复", () => {
  const issues = sample((a) => {
    a.stories[0].ref = "创世记 51:1";
    a.stories[1].ref = "创 1:1；2:4–2";
    a.stories[2].ref = "未收录 1:1";
    a.people[0].aliases = [a.people[0].name, "甲", "甲"];
    a.people[1].aliasRef = "创 1:0";
  });
  for (const path of ["stories[0].ref", "stories[1].ref", "stories[2].ref",
    "people[0].aliases[0]", "people[0].aliases[2]", "people[0].aliasRef", "people[1].aliasRef"])
    issue(issues, path);
});

test("坐标必须是底图内的有限数，四站另查游戏底图，来源和定位分级有约束", () => {
  const troas = atlas.places.findIndex((p) => p.id === "troas");
  const issues = sample((a) => {
    a.places[0].lon = 66;
    a.places[1].lat = 9;
    a.places[2].lat = Infinity;
    a.places[3].source = "javascript:alert(1)";
    a.places[4].certainty = "确定无疑";
    a.places[troas].lon = 40;
  });
  for (const path of ["places[0].lon", "places[1].lat", "places[2].lat",
    "places[3].source", "places[4].certainty", `places[${troas}].lon`]) issue(issues, path);
  issue(sample((a) => { a.places[0].lon = "44"; }), "places[0].lon");
  const moved = sample((a) => { a.places[0].lon += 0.1; });
  assert.deepEqual(moved.map((entry) => entry.severity), ["warning"]);
});

test("人物、地点、时期分别按 ID 查找；不能借家谱人物或错误类型补齐", () => {
  const issues = sample((a) => {
    a.stories[0].people = ["adam", "ur"];
    a.stories[0].places = ["ur", "ur", "noah"];
    a.stories[0].period = "elsewhere";
    a.journeys[0].person = "missing";
    a.journeys[0].period = "missing";
    a.journeys[0].stops[0] = { story: "absent", place: "absent" };
  });
  for (const path of ["stories[0].people[0]", "stories[0].people[1]", "stories[0].places[1]",
    "stories[0].places[2]", "stories[0].period", "journeys[0].person", "journeys[0].period",
    "journeys[0].stops[0].story", "journeys[0].stops[0].place"]) issue(issues, path);
});

test("站次校对主角、时期、实际地点和独立故事；允许同地往返，不能把关联当到访", () => {
  const naomi = atlas.journeys.findIndex((j) => j.id === "naomi");
  const issues = sample((a) => {
    const trip = a.journeys[0];
    const row = a.stories.find((s) => s.id === trip.stops[0].story);
    row.people = [];
    row.period = "exodus";
    row.places = ["haran"];
    a.journeys[1].stops.length = 1;
    a.journeys[naomi].stops[2].story = a.journeys[naomi].stops[0].story;
  });
  issue(issues, "journeys[0].stops[0].place");
  const messages = issues.filter((e) => e.path === "journeys[0].stops[0].story").map((e) => e.message);
  assert.ok(messages.some((m) => m.includes("主角")));
  assert.ok(messages.some((m) => m.includes("时期")));
  issue(issues, "journeys[1].stops");
  issue(issues, `journeys[${naomi}].stops[2].story`);
  const changed = sample((a) => a.journeys[naomi].stops.reverse());
  issue(changed, `journeys[${naomi}].stops`, "warning");
  assert.ok(changed.every((e) => e.severity === "warning"));
});

test("站序变动不能破坏路线图层或游戏连续四站", () => {
  const paul = atlas.journeys.findIndex((j) => j.id === "paul-2");
  const issues = sample((a) => {
    a.journeys[0].stops.reverse();
    a.journeys[paul].stops.reverse();
  });
  assert.match(issue(issues, "journeys[0].stops").message, /路线图层/);
  assert.match(issue(issues, `journeys[${paul}].stops`).message, /连续/);
});

test("稳定 ID 及外部反向引用：专题、词典、家谱、古今地名和书签", () => {
  const issues = sample((a) => {
    a.people[0].id = "new-noah";
    a.places[0].id = "new-ararat";
    const topicStory = topics[0].stories[0];
    a.stories = a.stories.filter((s) => s.id !== topicStory && s.id !== "read-the-law");
    a.journeys[1].id = "different-trip";
  });
  assert.match(issue(issues, "people[0].id").message, /家谱/);
  assert.match(issue(issues, "places[0].id").message, /古今地名/);
  assert.match(issue(issues, "journeys[1].id").message, /书签/);
  for (const source of ["专题", "词典"])
    assert.ok(issues.some((e) => e.path === "stories" && e.message.includes(source)));
  const n = atlas.stories.findIndex((s) => s.id === "mamre-visitors");
  issue(sample((a) => { a.stories[n].id = "changed-id"; }), `stories[${n}].id`);
});

test("有效但跨时期的课程与世界史链接、错卷的书卷导读仍会阻断", () => {
  const guide = atlas.stories.findIndex((s) => s.id === "guide-job");
  const event = atlas.stories.findIndex((s) => s.id === "saul-chosen");
  const issues = sample((a) => {
    a.stories[0].period = "paul";
    a.stories[event].period = "paul";
    a.stories[guide].ref = "创世记 1:1";
  });
  assert.match(issue(issues, "stories[0].period").message, /课程/);
  assert.match(issue(issues, `stories[${event}].period`).message, /世界史/);
  assert.match(issue(issues, `stories[${guide}].ref`).message, /书卷导读/);
});

test("命令行：默认及指定路径通过，资料错误和读取错误非零退出，不回显输入", () => {
  const cli = (...args) => spawnSync(process.execPath, ["scripts/audit.mjs", ...args], {
    cwd: new URL("../", import.meta.url), encoding: "utf8",
  });
  assert.equal(cli().status, 0);
  assert.equal(cli("data/atlas.json").status, 0);
  const invalid = cli("data/books.json");
  assert.equal(invalid.status, 1);
  assert.match(invalid.stderr, /error \$/);
  const syntax = cli("scripts/audit.mjs");
  assert.equal(syntax.status, 2);
  assert.match(syntax.stderr, /JSON/);
  assert.doesNotMatch(syntax.stderr, /import|readFile|SyntaxError/);
  assert.equal(cli("data/does-not-exist.json").status, 2);
});
