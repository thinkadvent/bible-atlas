import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { test } from "node:test";
import { plan, reviewPlan } from "../scripts/agents.mjs";

const readOnly = ["product", "ux", "scripture", "history", "geography", "genealogy", "reviewer"];
const writers = ["data", "architect", "frontend", "godot", "qa"];

test("十二个角色有可独立加载的任务说明，七个评审角色明确只读", () => {
  const roles = [...readOnly, ...writers];
  const dir = new URL("../.cursor/agents/", import.meta.url);
  assert.deepEqual(
    readdirSync(dir)
      .filter((name) => name.endsWith(".md"))
      .sort(),
    roles.map((role) => `atlas-${role}.md`).sort(),
  );
  for (const role of roles) {
    const id = `atlas-${role}`;
    const file = new URL(`${id}.md`, dir);
    const [, header, body] = readFileSync(file, "utf8").split(/^---\r?$/m);
    assert.match(header, new RegExp(`^name: ${id}\\r?$`, "m"));
    assert.match(header, /^description: \S/m);
    assert.equal(/^readonly: true\r?$/m.test(header), readOnly.includes(role), id);
    assert.match(body, /AGENTS\.md/);
  }
});

test("全员只读评审覆盖每个角色一次，独立核证先于复核和实现评估，QA 最后核收", () => {
  const stages = reviewPlan();
  const all = stages.flatMap((stage) => stage.tasks);
  assert.deepEqual(all.map(({ id }) => id).sort(), [...readOnly, ...writers].map((role) => `atlas-${role}`).sort());
  for (const key of ["task", "reject"]) {
    assert.equal(new Set(all.map((item) => item[key])).size, all.length, key);
  }
  assert.deepEqual(stages.map(({ tasks }) => tasks.map(({ id }) => id).sort()), [
    ["atlas-genealogy", "atlas-geography", "atlas-history", "atlas-product", "atlas-scripture"],
    ["atlas-architect", "atlas-reviewer", "atlas-ux"],
    ["atlas-data", "atlas-frontend", "atlas-godot"],
    ["atlas-qa"],
  ]);
});

test("没有路径也能预览只读任务，命令不宣称已执行，不接收混合路径", () => {
  const run = (...args) => spawnSync(process.execPath, ["scripts/agents.mjs", "--review-all", ...args], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
  });
  const result = run();
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /只读评审预览（未调用角色）/);
  for (const { tasks } of reviewPlan()) {
    for (const { id, task, reject } of tasks)
      assert.ok(result.stdout.includes(`${id}：${task}\n  退回条件：${reject}`), id);
  }
  const mixed = run("data/atlas.json");
  assert.equal(mixed.status, 1);
  assert.equal(mixed.stdout, "");
});

test("行程的经文和地理可并行核证，同一共享文件只交给一名写者", () => {
  const p = plan([
    "data/atlas.json",
    "./data/atlas.json",
    "data\\atlas.json",
    "src/atlas/Map.tsx",
    "godot/AtlasIndex.gd",
    "tests/atlas.spec.ts",
  ]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-architect"), ["data/atlas.json"]);
  assert.deepEqual(p.owners.get("atlas-frontend"), ["src/atlas/Map.tsx"]);
  assert.deepEqual(p.owners.get("atlas-godot"), ["godot/AtlasIndex.gd"]);
  assert.deepEqual(p.owners.get("atlas-qa"), ["tests/atlas.spec.ts"]);
  for (const role of readOnly) {
    assert.ok(p.reviewers.has(`atlas-${role}`));
    assert.ok(!p.owners.has(`atlas-${role}`));
  }
  assert.equal(p.prepare.at(-1), "npm run export:godot");
  assert.ok(p.verify.includes("npm run audit:data"));
  assert.ok(p.verify.includes("npm test"));
  assert.ok(p.verify.includes("npm run build && npm run test:ui"));
  assert.match(p.verify.join("\n"), /--import && .*smoke\.gd/);
});

test("校订亲属先生成家谱再导出一次，派生文件不派写者", () => {
  const p = plan([
    "data/kinship/curated.json",
    "data/family.json",
    "src/atlas/references.ts",
    "scripts/export-godot.mjs",
    "godot/atlas.json",
  ]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.generated, ["data/family.json", "godot/atlas.json"]);
  assert.ok(p.reviewers.has("atlas-genealogy"));
  assert.ok(p.reviewers.has("atlas-reviewer"));
  assert.ok(p.owners.get("atlas-architect").includes("data/kinship/curated.json"));
  assert.deepEqual(p.owners.get("atlas-godot"), ["scripts/export-godot.mjs"]);
  assert.equal(p.prepare.length, 2);
  assert.match(p.prepare[0], /import-family\.py/);
  assert.equal(p.prepare[1], "npm run export:godot");
});

test("专题进入共享图集但不重建家谱或充当航程副本来源", () => {
  const p = plan(["data/topics.json", "godot/atlas.json"]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-architect"), ["data/topics.json"]);
  assert.deepEqual(p.generated, ["godot/atlas.json"]);
  assert.ok(p.reviewers.has("atlas-scripture"));
  assert.ok(p.reviewers.has("atlas-history"));
  assert.ok(p.reviewers.has("atlas-reviewer"));
  assert.deepEqual(p.prepare, ["npm run export:godot"]);
  assert.ok(p.verify.includes("npm run audit:data"));
  assert.ok(p.verify.includes("npm run build && npm run test:ui"));
  assert.match(p.verify.join("\n"), /smoke\.gd/);
  assert.equal(plan(["data/topics.json", "godot/voyage.json"]).pending.length, 1);
});

test("经节地名索引、地貌和章节标准不触发或放行 Godot 导出", () => {
  const sources = ["data/maps/physical.json", "data/place-mentions.json"];
  const p = plan([...sources, "data/verse-counts.json"]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-architect"), sources);
  assert.deepEqual(p.owners.get("atlas-data"), ["data/verse-counts.json"]);
  assert.ok(p.reviewers.has("atlas-geography"));
  assert.ok(p.reviewers.has("atlas-scripture"));
  assert.ok(p.reviewers.has("atlas-reviewer"));
  assert.deepEqual(p.prepare, []);
  assert.deepEqual(p.verify, [
    "npm run lint",
    "npm run audit:data",
    "npm test",
    "npm run build && npm run test:ui",
  ]);
  assert.equal(plan([...sources, "data/verse-counts.json", "godot/atlas.json"]).pending.length, 1);
  assert.throws(() => plan(["data/place-mentions.json", "src\\Scripture.Local\\index.json"]), /私有经文/);
});

test("建筑与器物由专业角色核证，网页静态收录，不据此重导游戏", () => {
  const files = ["data/objects.json", "src/atlas/objects.ts"];
  const diagram = "src/atlas/encyclopedia/Tabernacle.tsx";
  const p = plan([...files, "src/editor/objects.ts", diagram]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-architect"), files);
  assert.deepEqual(p.owners.get("atlas-data"), ["src/editor/objects.ts"]);
  assert.deepEqual(p.owners.get("atlas-frontend"), [diagram]);
  for (const role of ["scripture", "history", "geography", "genealogy", "reviewer", "ux"])
    assert.ok(p.reviewers.has(`atlas-${role}`));
  assert.deepEqual(p.prepare, []);
  assert.ok(p.verify.includes("npm run audit:data"));
  assert.ok(p.verify.includes("npm run build:pages && npm run test:pages"));
  assert.ok(p.verify.includes("npm run dist:portable && npm run test:portable"));
  assert.equal(plan([...files, "godot/atlas.json"]).pending.length, 1);
});

test("编辑器校验和审校脚本交数据工程师，界面与测试分别派工", () => {
  const data = ["data/verse-counts.json", "scripts/audit.mjs", "src/editor/validation.ts"];
  const ui = ["editor.html", "src/atlas/reader/themes.ts", "src/editor/main.tsx"];
  const p = plan([...data, ...ui, "tests/editor.spec.ts"]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-data"), data);
  assert.deepEqual(p.owners.get("atlas-frontend"), ui);
  assert.deepEqual(p.owners.get("atlas-qa"), ["tests/editor.spec.ts"]);
  assert.ok(p.reviewers.has("atlas-ux"));
  assert.ok(p.reviewers.has("atlas-architect"));
  assert.equal(p.verify.filter((cmd) => cmd === "npm run audit:data").length, 1);
  assert.deepEqual(plan(["scripts/audit.mjs"]).verify, ["npm run lint", "npm run audit:data", "npm test"]);
  assert.ok(plan(["src/editor/validation.ts"]).verify.includes("npm run audit:data"));
});

test("专题界面按内容选择专业评审，仍由前端单独写入", () => {
  for (const [file, reviewer] of [
    ["src/atlas/encyclopedia/events.ts", "atlas-history"],
    ["src/atlas/encyclopedia/Citations.tsx", "atlas-scripture"],
    ["src/atlas/encyclopedia/relationships.ts", "atlas-genealogy"],
    ["src/atlas/map/Measurement.tsx", "atlas-geography"],
  ]) {
    const p = plan([file]);
    assert.deepEqual([...p.owners], [["atlas-frontend", [file]]]);
    assert.ok(p.reviewers.has("atlas-ux"));
    assert.ok(p.reviewers.has(reviewer), file);
    assert.deepEqual(p.prepare, []);
    assert.ok(p.verify.includes("npm run build && npm run test:ui"));
  }
});

test("新场景和游戏脚本由 Godot 实施，独立验收仍归 QA", () => {
  const game = ["godot/Dossier.tscn", "godot/JourneyProgress.gd"];
  const checks = ["godot/smoke.gd", "godot/world_smoke.gd"];
  const p = plan([...game, ...checks]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-godot"), game);
  assert.deepEqual(p.owners.get("atlas-qa"), checks);
  assert.deepEqual(p.prepare, []);
  assert.equal(p.verify.length, 1);
  assert.match(p.verify[0], /--import && .*smoke\.gd && .*world_smoke\.gd/);
});

test("离线入口变更要求打包后断网冷启动", () => {
  const p = plan(["tests/portable.mjs", "scripts/portable.mjs"]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-qa"), ["tests/portable.mjs"]);
  assert.ok(p.verify.includes("npm run dist:portable && npm run test:portable"));
});

test("Pages 发布检查只构建静态站，不会执行部署", () => {
  const checks = ["playwright.pages.config.ts", "tests/pages.mobile.ts"];
  const p = plan([".github/workflows/pages.yml", "scripts/pages.mjs", ...checks]);
  assert.deepEqual(p.pending, []);
  assert.deepEqual(p.owners.get("atlas-qa"), checks);
  assert.deepEqual(p.owners.get("主控"), [".github/workflows/pages.yml"]);
  assert.deepEqual(p.verify, ["npm run lint", "npm test", "npm run build:pages && npm run test:pages"]);
});

test("一次导出不代表全部产物都有来源，逐项检查混入的副本", () => {
  const source = "data/kinship/curated.json";
  assert.deepEqual(plan([source, "godot/atlas.json"]).pending, []);
  for (const unrelated of ["godot/maps/relief.webp", "godot/aegean.png", "godot/voyage.json"]) {
    const p = plan([source, "godot/atlas.json", unrelated]);
    assert.equal(p.pending.length, 1);
    assert.ok(p.pending[0].startsWith(unrelated));
  }
  const maps = plan(["data/maps/routes.json", "godot/maps/routes.json", "godot/maps/regions.json"]);
  assert.equal(maps.pending.length, 1);
  assert.match(maps.pending[0], /data\/maps\/regions\.json/);
  assert.deepEqual(
    plan(["scripts/relief.py", "data/maps/relief.webp", "godot/maps/relief.webp"]).pending,
    [],
  );
});

test("单端小改不启动另一端的验证链，导出输入单独识别", () => {
  const ui = plan(["src/atlas/MindMap.tsx"]);
  assert.deepEqual([...ui.reviewers], ["atlas-ux"]);
  assert.deepEqual(ui.prepare, []);
  assert.deepEqual(ui.verify, ["npm run lint", "npm run build && npm run test:ui"]);
  const game = plan(["godot/Voyage.gd"]);
  assert.deepEqual(game.prepare, []);
  assert.equal(game.verify.length, 1);
  assert.match(game.verify[0], /smoke\.gd/);
  const chart = plan(["godot/.source/bounds.json", "godot/.source/aegean.webp"]);
  assert.deepEqual(chart.pending, []);
  assert.deepEqual(chart.owners.get("atlas-godot"), ["godot/.source/bounds.json"]);
  assert.match(chart.prepare[0], /render_chart\.py/);
  assert.equal(chart.prepare[1], "npm run export:godot");
});

test("无源副本和未分配文件需主控确认；私有经文不能进入输出", () => {
  const p = plan(["godot/atlas.json", "data/family.json", "new-area/file"]);
  assert.equal(p.owners.size, 0);
  assert.equal(p.pending.length, 3);
  assert.throws(() => plan(["../data/atlas.json"]), /相对文件路径/);
  const result = spawnSync(process.execPath, ["scripts/agents.mjs", "data/../scripture.local/private.txt"], {
    cwd: new URL("../", import.meta.url),
    encoding: "utf8",
  });
  assert.equal(result.status, 1);
  assert.match(result.stderr, /私有经文/);
  assert.doesNotMatch(result.stdout + result.stderr, /private\.txt/);
});
