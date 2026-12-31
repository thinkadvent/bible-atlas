import { readFile } from "node:fs/promises";
import { expect, test, type Locator, type Page } from "@playwright/test";
import atlas from "../data/atlas.json" with { type: "json" };

const phone = { viewport: { width: 375, height: 812 }, isMobile: true, hasTouch: true };
const button = (root: Page | Locator, name: string | RegExp) =>
  root.getByRole("button", { name, exact: true });

async function download(page: Page, trigger: Locator) {
  const pending = page.waitForEvent("download");
  await trigger.click();
  const file = await pending;
  return {
    name: file.suggestedFilename(),
    mimeType: "application/json",
    buffer: await readFile(await file.path()),
  };
}

async function upload(page: Page, action: string, file: Awaited<ReturnType<typeof download>>) {
  const pending = page.waitForEvent("filechooser");
  await button(page, action).click();
  await (await pending).setFiles(file);
}

async function openProfile(page: Page, category: "人物" | "地点", query: string, identity: RegExp) {
  await button(page, "搜索").click();
  const dialog = page.getByRole("dialog");
  const categories = dialog.getByRole("group", { name: "搜索类别", exact: true });
  await button(categories, category).click();
  await dialog.getByLabel("检索", { exact: true }).fill(query);
  const group = dialog.getByRole("region", { name: category, exact: true });
  await button(group, identity).click();
  return dialog;
}

test("独立编辑器：错误阻止导出，撤销修复，整份图集可导出再导入", async ({ page }) => {
  await page.goto("/editor.html");
  const id = "lydia-riverside";
  const row = atlas.stories.find((story) => story.id === id)!;
  const select = async () => {
    await page.getByLabel("搜索资料").fill(id);
    await page.getByTitle(`${row.title} · ${id}`, { exact: true }).click();
    await expect(page.getByLabel("故事 ID")).toHaveValue(id);
  };
  await select();
  await expect(page.getByLabel("故事 ID")).not.toBeEditable();
  const summary = page.getByLabel("摘要", { exact: true });
  const ref = page.getByLabel("出处", { exact: true });
  const save = button(page, "导出 JSON");
  const edit = "校对样本：河边的相遇。";
  await summary.fill(edit);
  await expect(page.getByLabel("实时预览")).toContainText(edit);
  await ref.fill("使徒行传 16:15–12");
  await expect(save).toBeDisabled();
  await button(page, /问题清单/).click();
  await button(page.getByRole("dialog"), /出处无法解析/).click();
  await expect(ref).toBeFocused();
  await button(page, "撤销").click();
  await expect(ref).toHaveValue(row.ref);
  await expect(save).toBeEnabled();
  await button(page, "重做").click();
  await expect(save).toBeDisabled();
  await button(page, "撤销").click();

  const file = await download(page, save);
  expect(JSON.parse(file.buffer.toString())).toEqual({
    ...atlas,
    stories: atlas.stories.map((s) => s.id === id ? { ...s, summary: edit } : s),
  });
  await upload(page, "导入 JSON", { ...file, buffer: Buffer.from('{"version":1}') });
  await expect(page.getByRole("dialog")).toContainText("完整的 atlas.json");
  await button(page, "知道了").click();
  await expect(summary).toHaveValue(edit);
  await button(page, "恢复内置图集").click();
  await button(page, "确认恢复").click();
  await select();
  await expect(summary).toHaveValue(row.summary);
  await upload(page, "导入 JSON", file);
  await button(page, "确认导入").click();
  await expect(button(page, "撤销")).toBeDisabled();
  await select();
  await expect(summary).toHaveValue(edit);
  await page.reload();
  await expect(page.getByLabel("故事 ID")).toHaveValue(id);
  await expect(summary).toHaveValue(edit);
});

test("地点与人物脉络互查：时期筛选可返回，同名君王不串故事", async ({ page }) => {
  await page.goto("/");
  const dialog = await openProfile(page, "地点", "路斯", /伯特利/);
  const history = dialog.getByRole("region", { name: "历史脉络" });
  await expect(history).toContainText("提及地名不等于");
  await expect(history.locator('[data-story="tent-at-bethel"]')).toBeVisible();
  await button(history, "王国分裂").click();
  await expect(history.locator('[data-story="tent-at-bethel"]')).toHaveCount(0);
  const event = history.locator('[data-period="divided"] [data-story="amos-7"]');
  await expect(event).toContainText("伯特利祭司与牧人");
  const citation = button(event, "查目录 · 阿摩司书 7:1–17");
  await expect(citation).toBeVisible();
  await button(event, /耶罗波安 · 约阿施的儿子/).click();
  const life = dialog.getByRole("region", { name: "生平脉络" });
  await expect(life).toContainText("不一定是本人到访");
  await expect(life.locator('[data-story="kingdom-splits"]')).toHaveCount(0);
  await button(life.locator('[data-story="amos-7"]'), "伯特利").click();
  await expect(dialog.locator(".place-banner h3")).toHaveText("伯特利");
  await button(dialog, "返回耶罗波安").click();
  await button(dialog, "返回伯特利").click();
  await expect(button(history, "王国分裂")).toHaveAttribute("aria-pressed", "true");
  await expect(event).toBeVisible();
  await citation.click();
  await expect(dialog.locator(".catalog-heading")).toContainText("阿摩司书 7:1–17");
});

test("关系查询：两段亲子路径含中间人，不能把本人或未知路径当作亲属", async ({ page }) => {
  await page.goto("/");
  const dialog = await openProfile(page, "人物", "亚伯拉罕", /以撒的父亲/);
  await button(dialog, "查两人关系").click();
  const panel = dialog.getByRole("region", { name: "两人关系查询" });
  const target = panel.getByLabel("查找终点人物");
  await target.fill("雅各");
  await panel.locator('[data-member="jacob"]').click();
  await expect(panel.getByRole("status")).toContainText("亚伯拉罕是雅各的祖父 · 2 段");
  const path = panel.getByRole("list", { name: "已收录关系路径" });
  await expect(path.locator("[data-member]")).toHaveCount(3);
  expect(await path.locator("[data-member]").evaluateAll((nodes) =>
    nodes.map((node) => node.getAttribute("data-member")),
  )).toEqual(["abraham", "isaac", "jacob"]);
  await expect(path.locator('[data-kind="parent"]')).toHaveCount(2);
  await button(panel, /更换终点/).click();
  await target.fill("亚伯拉罕");
  await panel.locator('[data-member="abraham"]').click();
  await expect(panel.getByRole("status")).toContainText("同一人");
  await button(panel, /更换终点/).click();
  await target.fill("吕底亚");
  await panel.locator('[data-member="lydia"]').click();
  await expect(panel.getByRole("status")).toContainText("不能据此断定");
  await expect(path).toHaveCount(0);
});

test("人物、家谱与旅程共用 ID：拒绝坏备份，合并恢复收藏并保留本机笔记", async ({ page }) => {
  await page.goto("/");
  await button(page, "收藏").click();
  const dialog = await openProfile(page, "人物", "亚伯拉罕", /以撒的父亲/);
  await button(dialog, "收藏人物 · 亚伯拉罕").click();
  await button(dialog, "写笔记 · 人物 · 亚伯拉罕").click();
  const text = dialog.getByLabel("研读笔记");
  const note = "从吾珥到哈兰，先向北走。";
  await text.fill(note);
  await button(dialog, "保存笔记").click();
  await button(dialog, "查看亚伯拉罕的家谱").click();
  await dialog.locator(".family-evidence > summary").click();
  await button(dialog, "收藏家谱 · 亚伯拉罕").click();
  await page.reload();
  await button(page, "我的收藏").click();
  const notebook = dialog.getByRole("region", { name: "研读收藏与笔记" });
  const person = notebook.getByRole("group", { name: "人物 · 亚伯拉罕" });
  const family = notebook.getByRole("group", { name: "家谱 · 亚伯拉罕" });
  const trip = button(dialog, /亚伯拉罕的旅程/);
  await expect(person).toContainText(note);
  await expect(trip).toBeVisible();
  const backup = await download(page, button(notebook, "导出备份"));
  const data = JSON.parse(backup.buffer.toString());
  expect(data).toEqual({
    format: "atlas:notebook", version: 1, saved: ["abraham"],
    entries: expect.arrayContaining([
      { target: { kind: "person", id: "abraham" }, saved: true, note },
      { target: { kind: "family", id: "abraham" }, saved: true, note: "" },
    ]),
  });
  expect(data.entries).toHaveLength(2);

  await button(family, "取消收藏家谱 · 亚伯拉罕").click();
  await button(person, "取消收藏人物 · 亚伯拉罕").click();
  await button(person, "编辑笔记 · 人物 · 亚伯拉罕").click();
  const revised = "本机校订：另查示剑。";
  await text.fill(revised);
  await button(person, "保存笔记").click();
  await page.keyboard.press("Escape");
  await button(page, "取消收藏").click();
  await button(page, "我的收藏").click();
  const invalid = { target: { kind: "place", id: "not-a-site" }, saved: true, note: "" };
  await upload(page, "导入备份", {
    ...backup, buffer: Buffer.from(JSON.stringify({ ...data, entries: [...data.entries, invalid] })),
  });
  await expect(notebook).toContainText("原有收藏和笔记未更改");
  await expect(button(notebook, "确认导入")).toHaveCount(0);
  await expect(person).toContainText(revised);
  await expect(family).toHaveCount(0);
  await expect(trip).toHaveCount(0);
  await upload(page, "导入备份", backup);
  await expect(notebook).toContainText("保留本机版本");
  await expect(trip).toHaveCount(0);
  await button(notebook, "确认导入").click();
  await page.reload();
  await button(page, "我的收藏").click();
  await expect(trip).toHaveCount(1);
  await expect(family).toHaveCount(1);
  await expect(button(person, "取消收藏人物 · 亚伯拉罕")).toHaveAttribute("aria-pressed", "true");
  await expect(person).toContainText(revised);
  await button(person, /打开人物 · 亚伯拉罕/).click();
  await expect(dialog.getByRole("region", { name: "生平脉络" })).toBeVisible();
});

test("自然地理：保留约旦河断段，独立切换河流、山脉、旷野及地名", async ({ page }) => {
  await page.goto("/");
  const map = page.locator(".map-window");
  await button(page, "地图图层").click();
  const layers = page.getByRole("group", { name: "自然地理" });
  await expect(map.locator("[data-feature]")).toHaveCount(0);
  for (const name of ["河流", "山脉", "旷野"]) {
    const toggle = button(layers, name);
    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-pressed", "true");
  }
  // The two sides of the lake are separate polylines; ignore duplicate strokes.
  const river = map.locator('[data-feature="jordan"] polyline');
  const segments = await river.evaluateAll((lines) =>
    [...new Set(lines.map((line) => line.getAttribute("points")))],
  );
  expect(segments).toHaveLength(2);
  for (const points of segments) expect(points).toMatch(/^[-\d., ]+$/);
  const mountains = map.locator('[data-feature="lebanon-range"] > path');
  const desert = map.locator('[data-feature="syrian-desert"] > path');
  await expect(mountains).toBeInViewport();
  await expect(desert).toBeInViewport();
  await expect(map.locator(".caption.river").filter({ hasText: "幼发拉底河" })).toBeInViewport();
  await button(page, "地名标注").click();
  await expect(map.locator(".caption")).toHaveCount(0);
  await expect(desert).toBeVisible();
  await button(layers, "河流").click();
  await expect(map.locator(".physical-river, .physical-delta")).toHaveCount(0);
  await expect(mountains).toBeVisible();
  await button(layers, "旷野").click();
  await expect(desert).toHaveCount(0);
  await button(layers, "山脉").click();
  await expect(map.locator("[data-feature]")).toHaveCount(0);
  await expect(map.locator(".marker.active")).toHaveAccessibleName("第1站 吾珥");
});

test("测距模式拖图不落点，点空白处取坐标，Esc 先关图层再退出测距", async ({ page }) => {
  await page.goto("/");
  await button(page, "地图测距").click();
  const map = page.locator(".map-window");
  const bar = page.getByRole("group", { name: "两点测距" });
  const rect = (await map.boundingBox())!;
  const x = rect.x + rect.width / 2, y = rect.y + rect.height / 2;
  const image = map.locator(".terrain img");
  const before = (await image.boundingBox())!;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y, { steps: 5 });
  await page.mouse.up();
  await expect.poll(async () => (await image.boundingBox())!.x).toBeGreaterThan(before.x + 40);
  await expect(bar).toContainText("请选择起点 A");
  await button(page, "地图图层").click();
  await button(page, "地名标注").click();
  await button(page, "人物路线").click();
  await page.keyboard.press("Escape");
  await expect(page.locator(".layers")).toHaveCount(0);
  await page.mouse.click(x, y);
  await expect(bar).toContainText(/A · \d+\.\d{2}°E, \d+\.\d{2}°N/);
  await page.keyboard.press("Escape");
  await expect(bar).toHaveCount(0);
  await expect(button(page, "地图测距")).toBeFocused();
});

test.describe("窄屏触控", () => {
  test.use(phone);

  test("编辑器：拒绝重复 ID，新建故事按 ID 关联同名人物并预览", async ({ page }) => {
    await page.goto("/editor.html");
    await button(page, "目录").tap();
    await button(page, "新增故事").tap();
    const dialog = page.getByRole("dialog");
    const id = dialog.getByLabel("故事 ID");
    await id.fill("lydia-riverside");
    await expect(dialog.getByRole("alert")).toContainText("已有故事");
    await expect(button(dialog, "创建故事")).toBeDisabled();
    await id.fill("qa-mark");
    await button(dialog, "创建故事").tap();
    const save = button(page, "导出 JSON");
    await expect(save).toBeDisabled();
    await page.getByLabel("标题", { exact: true }).fill("校对样本：同行的约翰");
    await page.getByLabel("时期", { exact: true }).selectOption("paul");
    await page.getByLabel("出处", { exact: true }).fill("使徒行传 13:5");
    await page.getByLabel("摘要", { exact: true }).fill("测试别名与人物关联。");
    await button(page, "添加人物").tap();
    await dialog.getByLabel("搜索人物").fill("约翰");
    await button(dialog, /约翰 · john-mark/).tap();
    await page.keyboard.press("Escape");
    await expect(button(page, "移除人物 约翰 · john-mark")).toBeVisible();
    await button(page, "预览").tap();
    const preview = page.getByLabel("实时预览");
    await expect(preview).toContainText("校对样本：同行的约翰");
    await expect(preview.getByTitle("john-mark")).toHaveText("约翰");
    await expect(preview).toContainText("未关联地点");
    await expect(save).toBeInViewport({ ratio: 1 });
    const file = await download(page, save);
    const result: typeof atlas = JSON.parse(file.buffer.toString());
    expect(result.stories.filter((s) => s.id === "qa-mark")).toEqual([{
      id: "qa-mark", period: "paul", people: ["john-mark"], places: [],
      title: "校对样本：同行的约翰", ref: "使徒行传 13:5", summary: "测试别名与人物关联。",
    }]);
  });

  test("约瑟按身份选择，监护反向可查，进家谱再返回仍是原路径", async ({ page }) => {
    await page.goto("/");
    const dialog = await openProfile(page, "人物", "耶稣", /福音书的主角/);
    await button(dialog, "查两人关系").tap();
    const panel = dialog.getByRole("region", { name: "两人关系查询" });
    await panel.getByLabel("查找终点人物").fill("约瑟");
    await expect(panel.locator('[data-member="joseph"]')).toContainText("雅各的儿子");
    await panel.locator('[data-member="joseph-nazareth"]').tap();
    const edge = panel.locator(".relationship-edge");
    await expect(edge).toHaveAttribute("data-kind", "guardian");
    await expect(edge).toContainText("受照管者 → 照管人");
    const citation = button(edge, "查目录 · 马太福音 1:18–25");
    await expect(citation).toBeVisible();
    await button(panel, "交换起点和终点").tap();
    await expect(edge).toContainText("照管人 → 受照管者");
    await expect(edge).toContainText("不作生父");
    expect(await panel.evaluate((el) => el.scrollWidth - el.clientWidth)).toBe(0);
    await panel.locator('[data-member="joseph-nazareth"]').tap();
    await expect(dialog.locator(".kin-self h3")).toHaveText("约瑟");
    await button(dialog, "返回耶稣").tap();
    await expect(edge).toContainText("照管人 → 受照管者");
    await citation.tap();
    await expect(dialog.locator(".catalog-heading")).toContainText("马太福音 1:18–25");
  });

  test("地点笔记可单独保存，取消和确认删除不混淆", async ({ page }) => {
    await page.goto("/");
    const dialog = await openProfile(page, "地点", "路斯", /伯特利/);
    await button(dialog, "写笔记 · 地点 · 伯特利").tap();
    const editor = dialog.getByLabel("研读笔记");
    await editor.fill("  ");
    await expect(button(dialog, "保存笔记")).toBeDisabled();
    await editor.fill("核对古今地名");
    await button(dialog, "保存笔记").tap();
    await page.keyboard.press("Escape");
    await button(page, "我的收藏").tap();
    const place = dialog.getByRole("group", { name: "地点 · 伯特利" });
    await expect(place).toContainText("核对古今地名");
    await expect(button(place, "收藏地点 · 伯特利")).toHaveAttribute("aria-pressed", "false");
    await button(place, "编辑笔记 · 地点 · 伯特利").tap();
    await button(place, "删除笔记").tap();
    await button(place, "取消").tap();
    await expect(editor).toHaveValue("核对古今地名");
    await button(place, "删除笔记").tap();
    await button(place, "确认删除").tap();
    await expect(place).toHaveCount(0);
    await expect(button(dialog, "导出备份")).toBeDisabled();
  });

  test("测距按原始站点坐标计算，缩放、重选及清空不改变旅程", async ({ page }) => {
    await page.goto("/");
    await button(page, "地图图层").tap();
    await button(page, "河流").tap();
    await button(page, "地图图层").tap();
    await expect(page.locator('[data-feature="euphrates"]')).toBeInViewport();
    await button(page, "地图测距").tap();
    const bar = page.getByRole("group", { name: "两点测距" });
    const a = button(page, "第1站 吾珥");
    const b = button(page, "第2站 哈兰");
    await expect(bar).toBeInViewport({ ratio: 1 });
    await expect(button(bar, "清空")).toBeDisabled();
    await a.tap();
    await expect(bar).toContainText("A · 吾珥");
    await b.tap();
    // Spherical cosine rule, 6371 km radius: (46.10, 30.96) → (39.03, 36.86).
    await expect(bar).toContainText("直线约 925 公里");
    await expect(bar).toContainText("非实际路程");
    await expect(page.locator(".measure-overlay text")).toHaveText(["A", "B"]);
    await button(page, "放大").tap();
    await expect(bar).toContainText("直线约 925 公里");
    await button(page, "显示完整旅程").tap();
    await b.tap();
    await expect(bar).toContainText("A · 哈兰");
    await b.tap();
    await expect(bar).toContainText("直线0 公里");
    await button(bar, "清空").tap();
    await expect(bar).toContainText("请选择起点 A");
    await expect(page.locator(".measure-overlay circle")).toHaveCount(0);
    await button(bar, "退出测距").tap();
    await expect(page.locator(".marker.active")).toHaveAccessibleName("第1站 吾珥");
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await b.tap();
    await expect(page.locator("h1")).toHaveText("从哈兰再出发");
  });
});
