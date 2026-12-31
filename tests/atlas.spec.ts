import { test, expect, type Page } from "@playwright/test";
import atlas from "../data/atlas.json" with { type: "json" };
import voyage from "../godot/voyage.json" with { type: "json" };
const { periods, journeys, stories } = atlas;

async function openCategory(page: Page, name: "人物" | "地点" | "故事") {
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog
    .getByRole("group", { name: "搜索类别", exact: true })
    .getByRole("button", { name, exact: true })
    .click();
  return dialog;
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
});

test("小先知书按章节点查，离线从故事反查完整节段与伯特利", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.getByLabel("搜索", { exact: true }).click();
  await page.getByLabel("检索").fill("阿摩司书7：10");
  const people = page.getByRole("region", { name: "人物", exact: true });
  await expect(people).toContainText("伯特利的祭司");
  await expect(page.getByRole("dialog")).not.toContainText("希勒家的儿子");
  await page
    .getByRole("region", { name: "故事", exact: true })
    .locator(".result")
    .click();
  await expect(page.locator("h1")).toHaveText("伯特利祭司与牧人");
  const story = page.locator(".reading-body");
  await expect(story.locator('input[type="file"]')).toHaveCount(0);
  await page.locator(".ref-link").click();
  await expect(page.locator(".catalog-heading")).toContainText("阿摩司书 7:1–17");
  await page.keyboard.press("Escape");
  await story.getByRole("button", { name: "伯特利", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog.locator(".place-banner h3")).toHaveText("伯特利");
  await expect(dialog.locator('[data-story="amos-7"]')).toContainText("阿摩司书 7:1–17");
});

test("站点、自动播放、地名档案和本地收藏", async ({ page }) => {
  await page.getByLabel("收藏", { exact: true }).click();
  await page.reload();
  await page.getByLabel("我的收藏").click();
  await page.getByRole("dialog").getByText("亚伯拉罕的旅程").click();
  await page.getByLabel("第2站 哈兰").click();
  await page.locator(".reading-body>button").click();
  await expect(page.getByRole("dialog")).toContainText("哈兰");
  await page.keyboard.press("Escape");
  await page.getByLabel("下一站").click();
  await expect(page.locator(".reading-body")).toContainText("示剑");
  await page.getByText("播放旅程", { exact: false }).click();
  await expect(page.locator(".reading-body")).toContainText("伯特利", {
    timeout: 9000,
  });
  await page.getByText("暂停", { exact: false }).click();
});

test("分裂王国切换保留视野，图层可控", async ({ page }) => {
  const plate = page.locator(".terrain img");
  await page.locator(".timeline button").nth(4).click();
  await page.getByLabel("放大").click();
  const before = await plate.boundingBox();
  await page.locator(".timeline button").nth(5).click();
  await expect(page.locator(".overlay polygon")).toHaveCount(8);
  expect(await plate.boundingBox()).toEqual(before);
  await page.getByLabel("地图图层").click();
  await page.getByText("历史疆域", { exact: true }).click();
  await expect(page.locator(".overlay polygon")).toHaveCount(0);
});

test("十二个时期、每一段旅程和腓立比经文均可离线查阅", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  for (const [i, p] of periods.entries()) {
    await page.locator(".timeline button").nth(i).click();
    await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
      p.name,
    );
    await page.locator(".stop").first().click();
    await expect(page.locator(".reading-body p")).not.toBeEmpty();
  }
  const trips = page.getByRole("dialog").getByRole("region", { name: "旅程", exact: true });
  for (const j of journeys) {
    await page.getByTitle("旅程与专题", { exact: true }).click();
    await trips.getByRole("button", { name: j.title }).click();
    await expect(page.locator("h1")).toHaveText(j.title);
    await expect(page.locator(".stop")).toHaveCount(j.stops.length);
  }
  await page.getByLabel("搜索", { exact: true }).click();
  const philippi = voyage.stops[3];
  await page.getByLabel("检索").fill(philippi.title);
  await page
    .locator(".result")
    .filter({ hasText: philippi.ref })
    .first()
    .click();
  await expect(page.locator(".reading-body p")).toHaveText(philippi.summary);
  await expect(page.locator(".meta")).toContainText(philippi.ref);
});

test("手机布局可检索并阅读故事", async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await openCategory(page, "故事");
  await page.getByLabel("筛选时期").selectOption("exodus");
  const expected = stories.filter((s) => s.period === "exodus");
  const items = page.locator(".result");
  await expect(items).toHaveCount(20);
  const titles = await items.allTextContents();
  await page.getByLabel("故事下一页").click();
  await expect(items).toHaveCount(expected.length - 20);
  titles.push(...(await items.allTextContents()));
  expected.forEach((story, i) => expect(titles[i]).toContain(story.title));
  await page.locator(".result").first().click();
  await expect(page.locator(".reading-body")).toBeVisible();
  await page.getByLabel("收起旅程").click();
  await page.getByLabel("展开旅程").click();
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(390);
});

test("按书卷、章、节查地图，不把同一经节提及的地点连成路线", async ({
  page,
  context,
}) => {
  await context.setOffline(true);
  await page.getByTitle("圣经目录", { exact: true }).click();
  const modal = page.getByRole("dialog");
  await expect(modal.locator(".book-choice")).toHaveCount(39);
  await modal.getByLabel("创世记第1章", { exact: true }).click();
  await expect(modal).toContainText("此处暂无地图故事");
  await modal.getByText("跳至已收录章节").click();
  await expect(modal.locator(".catalog-story")).not.toHaveCount(0);
  await modal.getByText("新约", { exact: true }).click();
  await expect(modal.locator(".book-choice")).toHaveCount(27);
  await modal.getByLabel("查找书卷或章节").fill("徒16：12");
  await expect(modal.locator(".catalog-story")).toHaveCount(2);
  await modal.getByText("在地图中查看").click();
  await expect(page.locator("h1")).toHaveText("使徒行传 16:12");
  await expect(page.locator(".marker")).toHaveCount(2);
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await page.getByLabel("查看腓立比地点档案").click();
  await expect(modal).toContainText("监牢里的夜歌");
  await modal.getByText("相关人物", { exact: false }).first().click();
  await expect(modal).toContainText("吕底亚");
  await modal.getByText("途经旅程", { exact: false }).click();
  await modal.getByText("保罗第二次宣教之旅", { exact: false }).click();
  await expect(page.locator("h1")).toHaveText("在腓立比河边遇见吕底亚");
  await expect(page.locator(".marker.active")).toHaveAccessibleName(
    "第7站 腓立比",
  );
});

test("同名者各自保留身份和旅程，返回保留原始查询", async ({ page }) => {
  const modal = await openCategory(page, "人物");
  await modal.getByLabel("检索").fill("扫罗");
  await expect(modal.locator(".result")).toHaveCount(4);
  await expect(
    modal.locator(".result").filter({ hasText: "家谱 ·" }),
  ).toHaveCount(2);
  await modal.getByText("基士的儿子", { exact: false }).click();
  await expect(modal).not.toContainText("保罗第二次宣教之旅");
  await modal.getByText("大数人", { exact: false }).click();
  await expect(modal).toContainText("保罗第二次宣教之旅");
  await modal.getByText("返回扫罗").click();
  await modal.getByRole("button", { name: "返回人物列表", exact: true }).click();
  await expect(modal.getByLabel("检索")).toHaveValue("扫罗");
  await modal.getByLabel("检索").fill("矶法");
  await modal.locator(".result").click();
  await expect(modal.getByRole("heading").first()).toHaveText("彼得");
  await expect(modal).toContainText("约翰福音 1:40–42");
});

test("地点按别名查找，筛选时期、邻近地点，保留往返站次", async ({ page }) => {
  const modal = await openCategory(page, "地点");
  await modal.getByLabel("检索").fill("路斯");
  await modal.locator(".result").filter({ hasText: "伯特利" }).click();
  await modal.getByText("王国分裂", { exact: true }).click();
  const results = modal.locator(".result");
  await expect(results.filter({ hasText: "阿摩司书 7:1–17" })).toHaveCount(1);
  await expect(results.filter({ hasText: "创世记 12:8" })).toHaveCount(0);
  await modal.getByText("附近地点", { exact: false }).click();
  await expect(modal.locator(".result")).toHaveCount(5);
  await modal.locator(".result").first().click();
  await modal.getByText("返回伯特利").click();
  await modal.getByText("在地图上定位").click();
  await expect(page.locator(".marker")).toHaveAccessibleName(
    "查看伯特利地点档案",
  );
  await openCategory(page, "地点");
  await modal.getByLabel("检索").fill("伯利恒");
  await modal.locator(".result").first().click();
  await modal.getByText("途经旅程", { exact: false }).click();
  await expect(
    modal.locator(".result").filter({ hasText: "拿俄米" }),
  ).toHaveCount(2);
});

test("手机目录支持中文经节查询，不为未定位故事生成标记", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.getByTitle("圣经目录", { exact: true }).click();
  await page.getByText("全部书卷 · 搜索章节").click();
  const input = page.getByLabel("查找书卷或章节");
  await input.fill("哈巴谷书第二章第三节");
  await input.press("Enter");
  await expect(page.locator(".catalog-heading")).toContainText("哈巴谷书 2:3");
  await page.locator(".catalog-story").click();
  await expect(page.locator(".reading-body")).toContainText("仅显示时期背景");
  await expect(page.locator(".marker")).toHaveCount(0);
  await page.locator(".ref-link").click();
  await expect(page.locator(".catalog-heading")).toContainText("哈巴谷书 2:1–20");
});
