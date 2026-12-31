// A read-only handoff planner, not a model runner. Each path has one writer.
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { posix as path } from "node:path";

// Design reviews start before a list of changed files exists. Keep the
// specialist's question and rejection criterion in the role file itself.
const rounds = [
  ["界定问题与独立核证", ["product", "scripture", "history", "geography", "genealogy"]],
  ["复核断言、设计交互与接口", ["reviewer", "ux", "architect"]],
  ["检查规则和各端兼容性", ["data", "frontend", "godot"]],
  ["独立挑战合并后的方案", ["qa"]],
];

export function reviewPlan() {
  return rounds.map(([stage, roles]) => ({
    stage,
    tasks: roles.map((role) => {
      const id = `atlas-${role}`;
      const file = new URL(`../.cursor/agents/${id}.md`, import.meta.url);
      const text = readFileSync(file, "utf8");
      function field(label) {
        const lines = text.split(/\r?\n/).filter((line) => line.startsWith(label));
        const value = lines[0]?.slice(label.length).trim();
        if (lines.length !== 1 || !value) throw new Error(`${id} 需要且只能有一条「${label}」`);
        return value;
      }
      return { id, task: field("核验任务："), reject: field("退回条件：") };
    }),
  }));
}

function previewReview() {
  const stages = reviewPlan();
  console.log("全员只读评审预览（未调用角色）。主控逐轮交接证据，同轮可并行。");
  for (const [index, { stage, tasks }] of stages.entries()) {
    console.log(`第 ${index + 1} 轮：${stage}`);
    for (const { id, task, reject } of tasks) {
      console.log(`${id}：${task}\n  退回条件：${reject}`);
    }
  }
  console.log("逐人核收：证据定位 → 结论与限制 → 反例或复现 → 下游决定。未收到答复不能计为完成。");
}

// First match wins. More specific shared contracts precede general UI rules.
// [path glob, writer, preflight reviewers, downstream checks]
const rules = [
  [
    "{AGENTS.md,.cursor/agents/*.md,scripts/agents.mjs,tests/agents.test.mjs,.gitignore,godot/.gitignore}",
    "主控",
    [],
    ["node"],
  ],
  ["{README.md,docs/**,godot/README.md}", "主控", [], ["docs"]],
  [
    "{data/kinship/**,scripts/import-family.py}",
    "architect",
    ["scripture", "genealogy", "reviewer"],
    ["family"],
  ],
  [
    "data/atlas.json",
    "architect",
    ["scripture", "history", "geography", "genealogy", "reviewer"],
    ["shared"],
  ],
  ["data/place-notes.json", "architect", ["scripture", "history", "geography", "reviewer"], ["shared"]],
  ["data/topics.json", "architect", ["scripture", "history", "reviewer"], ["shared"]],
  [
    "data/maps/{routes,regions}.json",
    "architect",
    ["history", "geography", "reviewer"],
    ["audit", "web", "export"],
  ],
  ["data/maps/physical.json", "architect", ["geography", "reviewer"], ["audit", "node", "web"]],
  ["data/place-mentions.json", "architect", ["scripture", "geography", "reviewer"], ["audit", "node", "web"]],
  [
    "{data/objects.json,src/atlas/objects.ts}",
    "architect",
    ["scripture", "history", "geography", "genealogy", "reviewer"],
    ["audit", "node", "web", "pages", "portable"],
  ],
  ["{data/modern.json,data/world.json}", "architect", ["history", "geography", "reviewer"], ["shared"]],
  [
    "{data/books.json,data/book-guides.json,data/lessons.json,data/glossary.json,src/atlas/references.ts}",
    "architect",
    ["scripture", "reviewer"],
    ["shared"],
  ],
  ["data/verse-counts.json", "data", ["scripture", "reviewer"], ["audit", "node", "web"]],
  ["scripts/audit.mjs", "data", ["architect", "reviewer"], ["audit", "node"]],
  ["src/editor/{validation,objects}.ts", "data", ["architect", "reviewer"], ["audit", "node", "web"]],
  ["scripts/borders.py", "architect", ["geography"], ["borders", "shared"]],
  ["scripts/relief.py", "architect", ["geography"], ["relief", "shared"]],
  ["src/atlas/genealogy.ts", "architect", ["scripture", "genealogy"], ["web", "node"]],
  [
    "{src/atlas/data.ts,src/atlas/compare.ts,src/atlas/catalog.ts,src/atlas/study.ts}",
    "architect",
    ["scripture"],
    ["web", "node"],
  ],
  ["{godot/render_chart.py,godot/.source/bounds.json}", "godot", ["geography"], ["chart", "export"]],
  ["scripts/export-godot.mjs", "godot", ["architect"], ["export"]],
  ["godot/{smoke,world_smoke}.gd", "qa", [], ["game"]],
  ["godot/**", "godot", [], ["game"]],
  ["{tests/*.spec.ts,playwright.config.ts}", "qa", [], ["web"]],
  ["{tests/pages.mobile.ts,playwright.pages.config.ts}", "qa", [], ["pages"]],
  [".github/workflows/pages.yml", "主控", [], ["pages", "node"]],
  ["scripts/pages.mjs", "frontend", [], ["pages"]],
  ["tests/*.test.mjs", "qa", [], ["node"]],
  ["tests/portable.mjs", "qa", [], ["portable"]],
  [
    "src/atlas/encyclopedia/{Objects.tsx,Tabernacle.tsx,objects.css,tabernacle.css}",
    "frontend",
    ["ux", "scripture", "geography"],
    ["web", "pages", "portable"],
  ],
  [
    "src/atlas/encyclopedia/{Chronicle.tsx,events.ts}",
    "frontend",
    ["ux", "history", "scripture"],
    ["web", "node"],
  ],
  [
    "src/atlas/encyclopedia/{RelationshipPanel.tsx,relationships.ts}",
    "frontend",
    ["ux", "genealogy"],
    ["web", "node"],
  ],
  ["src/atlas/encyclopedia/Citations.tsx", "frontend", ["ux", "scripture"], ["web"]],
  ["src/atlas/map/{Measurement.tsx,distance.ts}", "frontend", ["ux", "geography"], ["web", "node"]],
  ["{src/**,public/**,index.html,editor.html,vite.config.ts}", "frontend", ["ux"], ["web"]],
  ["scripts/portable.mjs", "frontend", [], ["portable"]],
  ["{electron/**,electron-builder.yml,scripts/package-*,assets/desktop/**}", "frontend", [], ["desktop"]],
  ["{package*.json,tsconfig*.json,.oxlintrc.json,components.json}", "主控", [], ["node", "web"]],
];

// Running export:godot rewrites unrelated files too. Require a plausible
// input for each changed artifact, not just a reason to run the exporter.
const exporter = "scripts/export-godot.mjs";
const outputs = new Map([
  ["data/family.json", ["data/kinship/**", "scripts/import-family.py", "data/atlas.json", "data/books.json"]],
  ["data/maps/relief.webp", ["scripts/relief.py"]],
  ["data/maps/modern-borders.json", ["scripts/borders.py"]],
  ["godot/.source/aegean.webp", ["godot/render_chart.py", "godot/.source/bounds.json"]],
  ["godot/atlas.json", ["shared", exporter]],
  ["godot/voyage.json", ["data/atlas.json", "chart", exporter]],
  ["godot/aegean.png", ["chart", exporter]],
  ["godot/maps/relief.webp", ["data/maps/relief.webp", "scripts/relief.py"]],
  ["godot/maps/regions.json", ["data/maps/regions.json"]],
  ["godot/maps/routes.json", ["data/maps/routes.json"]],
]);

function relativePath(input) {
  const file = path.normalize(input.replaceAll("\\", "/"));
  if (/^(?:\/|[a-z]:|\.\.(?:\/|$)|-)|\p{Cc}/iu.test(file))
    throw new Error("只接受项目根目录下的相对文件路径");
  if (/(^|\/)scripture\.local(\/|$)/i.test(file))
    throw new Error("私有经文不参与派工，请改用经节编号或自造样本");
  return file;
}

export function plan(inputs) {
  const files = [...new Set(inputs.map(relativePath))].sort();
  const owners = new Map();
  const reviewers = new Set();
  const checks = new Set();
  const generated = [];
  const pending = [];

  for (const file of files) {
    if (outputs.has(file)) {
      generated.push(file);
      continue;
    }
    const rule = rules.find(([pattern]) => path.matchesGlob(file, pattern));
    if (!rule) {
      pending.push(`主控确认归属：${file}`);
      continue;
    }
    const [, owner, reviews, tasks] = rule;
    const role = owner === "主控" ? owner : `atlas-${owner}`;
    if (!owners.has(role)) owners.set(role, []);
    owners.get(role).push(file);
    for (const reviewer of reviews) reviewers.add(`atlas-${reviewer}`);
    for (const task of tasks) checks.add(task);
  }

  const prepare = [];
  if (checks.has("relief")) prepare.push("python3 scripts/relief.py <地图缓存目录>");
  if (checks.has("borders")) prepare.push("python3 scripts/borders.py <边界资料.zip>");
  if (checks.has("chart")) prepare.push("python3 godot/render_chart.py <地图缓存目录>");
  if (checks.has("family")) {
    prepare.push("python3 scripts/import-family.py <已核对的缓存目录>");
    checks.add("shared");
  } else if (files.includes("data/atlas.json") || files.includes("data/books.json")) {
    prepare.push("若人物 ID 或书卷映射有变，先核对身份表并重建家谱");
  }
  if (checks.has("shared")) {
    checks.add("audit");
    checks.add("web");
    checks.add("export");
  }
  if (checks.has("export")) {
    prepare.push("npm run export:godot");
    checks.add("node");
    checks.add("game");
  }
  for (const file of generated) {
    const sources = outputs.get(file);
    const matches = sources.some((source) =>
      source.includes("/") ? files.some((input) => path.matchesGlob(input, source)) : checks.has(source),
    );
    if (!matches) {
      const labels = sources.map((s) => ({ shared: "共享图集资料", chart: "示例海图" })[s] ?? s);
      pending.push(`${file} 缺少上游改动，请核对${labels.join(" 或 ")}`);
    }
  }
  if (owners.has("atlas-frontend") && checks.has("game")) {
    reviewers.add("atlas-product");
    reviewers.add("atlas-architect");
  }

  const verify = [];
  if (checks.has("docs")) verify.push("核对文档中的路径、命令和来源");
  if (["node", "web", "desktop", "portable", "pages"].some((target) => checks.has(target)))
    verify.push("npm run lint");
  if (checks.has("audit")) verify.push("npm run audit:data");
  if (checks.has("node")) verify.push("npm test");
  if (checks.has("web")) verify.push("npm run build && npm run test:ui");
  if (checks.has("pages")) verify.push("npm run build:pages && npm run test:pages");
  if (checks.has("game"))
    verify.push(
      "godot --headless --path godot --import && godot --headless --path godot --script res://smoke.gd && godot --headless --path godot --script res://world_smoke.gd",
    );
  if (checks.has("portable")) verify.push("npm run dist:portable && npm run test:portable");
  if (checks.has("desktop")) verify.push("在目标平台单独构建和验证桌面应用，勿与 Web 构建或测试并行");
  return { owners, reviewers, generated, prepare, verify, pending };
}

function changedFiles() {
  const git = (...args) => execFileSync("git", args, { encoding: "utf8" }).split("\0").filter(Boolean);
  return [
    ...git("diff", "--no-renames", "--name-only", "-z", "HEAD", "--"),
    ...git("ls-files", "--others", "--exclude-standard", "-z"),
  ];
}

if (import.meta.main) {
  try {
    const args = process.argv.slice(2);
    if (!args.length || args[0] === "--help") {
      console.log("npm run agents -- <相对文件路径...>  或  npm run agents -- --changed  或  npm run agents -- --review-all");
    } else if (args.length === 1 && args[0] === "--review-all") {
      previewReview();
    } else {
      const files = args.length === 1 && args[0] === "--changed" ? changedFiles() : args;
      const { owners, reviewers, generated, prepare, verify, pending } = plan(files);
      console.log(files.length ? "分工预览（未执行）。实际范围以主控任务单为准。" : "没有未提交改动。");
      for (const item of pending) console.log(`待确认：${item}`);
      if (reviewers.size) console.log(`先评审：${[...reviewers].join("、")}`);
      for (const [role, paths] of owners) console.log(`${role} 负责：${paths.join("、")}`);
      for (const file of generated) console.log(`派生文件，禁止手改：${file}`);
      for (const step of prepare) console.log(`主控依次准备：${step}`);
      for (const step of verify) console.log(`验收建议（主控或 atlas-qa）：${step}`);
      if (pending.length) process.exitCode = 1;
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
