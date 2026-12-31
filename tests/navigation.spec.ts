import { expect, test, type Page } from "@playwright/test";

const searchButton = (page: Page) => page.getByRole("button", { name: "搜索", exact: true });
const category = (page: Page, name: "全部" | "人物" | "地点" | "故事") =>
  page.getByRole("dialog")
    .getByRole("group", { name: "搜索类别", exact: true })
    .getByRole("button", { name, exact: true });

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
});

test("从经节经家谱查另一节，连退两次回到原节", async ({ page }) => {
  await page.getByTitle("圣经目录", { exact: true }).click();
  await page.getByLabel("查找书卷或章节").fill("创11:24");
  const names = page.locator(".chapter-family");
  if (!(await names.locator("button").first().isVisible())) await names.locator("summary").click();
  await names.getByText("拿鹤", { exact: true }).click();
  await page.locator(".family-evidence > summary").click();
  await page.locator(".kin-source").getByText("创世记 11:22").click();
  await expect(page.locator(".catalog-heading")).toContainText("创世记 11:22");
  await page.getByText("返回拿鹤的家谱").click();
  await page.getByText("返回圣经目录").click();
  await expect(page.locator(".catalog-heading")).toContainText("创世记 11:24");
});

test("跨类别保留关键词，故事时期不影响全部结果，地点档案返回原列表", async ({ page }) => {
  await searchButton(page).click();
  const dialog = page.getByRole("dialog");
  const query = dialog.getByLabel("检索", { exact: true });
  const period = dialog.getByLabel("筛选时期", { exact: true });
  const stories = dialog.getByRole("region", { name: "故事", exact: true });
  const places = dialog.getByRole("region", { name: "地点", exact: true });
  await expect(category(page, "全部")).toHaveAttribute("aria-pressed", "true");
  await query.fill("伯特利");
  await category(page, "故事").click();
  await expect(query).toHaveValue("伯特利");
  await expect(stories).toContainText("创世记 12:8");
  await period.selectOption("divided");
  await expect(stories).toContainText("阿摩司书 7:1–17");
  await expect(stories).not.toContainText("创世记 12:8");

  await category(page, "全部").click();
  await expect(query).toHaveValue("伯特利");
  await expect(period).toBeHidden();
  await expect(stories).toContainText("创世记 12:8");
  await expect(stories).toContainText("阿摩司书 7:1–17");
  await category(page, "人物").click();
  await expect(query).toHaveValue("伯特利");
  await expect(dialog.getByRole("region", { name: "人物", exact: true })).toContainText("伯特利的祭司");
  await expect(stories).toHaveCount(0);
  await category(page, "地点").click();
  await expect(query).toHaveValue("伯特利");
  const bethel = places.getByRole("button", { name: /伯特利/ });
  await bethel.click();
  await expect(dialog.locator(".place-banner h3")).toHaveText("伯特利");
  await dialog.getByRole("button", { name: "返回地点列表", exact: true }).click();
  await expect(category(page, "地点")).toHaveAttribute("aria-pressed", "true");
  await expect(query).toHaveValue("伯特利");
  await expect(bethel).toBeVisible();
  await expect(stories).toHaveCount(0);
});

test("附近地点返回保留分栏，切回故事保留时期", async ({ page }) => {
  await searchButton(page).click();
  await category(page, "地点").click();
  await page.getByLabel("检索").fill("Ｂｅｔｈｅｌ");
  await page.locator(".result").first().click();
  const dialog = page.getByRole("dialog");
  await dialog.getByText("王国分裂", { exact: true }).click();
  const sections = dialog.locator(".profile-sections");
  await sections.getByText("附近地点").click();
  await dialog.locator(".result").first().click();
  await dialog.getByText("返回伯特利").click();
  await expect(sections.locator("[aria-pressed=true]")).toContainText("附近地点");
  await sections.getByText("故事").click();
  await expect(dialog.locator(".era-tags [aria-pressed=true]")).toHaveText("王国分裂");
  await expect(dialog.locator(".result").filter({ hasText: "创世记 12:8" })).toHaveCount(0);
});

test("翻页后查看人物档案，退回保留页码与滚动位置", async ({ page }) => {
  await searchButton(page).click();
  await category(page, "人物").click();
  await page.getByLabel("人物下一页").click();
  const list = page.locator(".results");
  const row = list.locator(".result").last();
  await row.scrollIntoViewIfNeeded();
  const name = await row.textContent();
  const pos = await list.evaluate((el) => el.scrollTop);
  expect(pos).toBeGreaterThan(0);
  await row.click();
  await page.getByRole("button", { name: "返回人物列表", exact: true }).click();
  await expect(page.locator(".search-pages")).toContainText("2 /");
  await expect(row).toHaveText(name!);
  await expect(row).toBeFocused();
  await expect.poll(() => list.evaluate((el) => el.scrollTop)).toBeCloseTo(pos, 0);
  await page.getByLabel("检索").fill("矶法");
  await expect(list.locator(".result")).toContainText("彼得");
  await page.getByLabel("清空关键词").click();
  await expect(page.locator(".search-pages")).toContainText("1 /");
});

test("键盘查经节返回，恢复档案中原来的按钮，Tab 不会跳回页首", async ({ page }) => {
  await page.getByRole("button", { name: "地点志", exact: true }).click();
  const dialog = page.getByRole("dialog");
  await dialog.getByLabel("检索", { exact: true }).fill("耶路撒冷");
  await dialog.getByRole("region", { name: "地点", exact: true }).locator(".result").first().click();
  const citation = dialog.locator(".profile-event").getByRole("button", {
    name: "查目录 · 撒母耳记下 5:6–12", exact: true,
  });
  await citation.focus();
  await expect(citation).toBeInViewport();
  const offset = () => dialog.locator(".results").evaluate((el) => el.scrollTop);
  const before = await offset();
  expect(before).toBeGreaterThan(0);
  await citation.press("Enter");
  await expect(dialog.locator(".catalog-heading")).toContainText("撒母耳记下 5:6–12");
  await dialog.getByRole("button", { name: "返回耶路撒冷" }).press("Enter");
  await expect(citation).toBeFocused();
  await expect.poll(offset).toBeCloseTo(before, 0);
  await page.keyboard.press("Tab");
  await expect(dialog.locator(".profile-chronicle :focus")).toHaveCount(1);
});

test("键盘编辑不换站，查空白章节打开目录，关闭后可继续原旅程", async ({ page }) => {
  await page.keyboard.press("ArrowRight");
  await expect(page.locator("h1")).toHaveText("从哈兰再出发");
  await page.keyboard.press("/");
  const input = page.getByLabel("检索");
  await input.fill("创1");
  await input.press("ArrowLeft");
  await page.getByText("打开圣经目录").click();
  await expect(page.locator(".catalog-heading")).toContainText("创世记 1 章");
  await expect(page.getByRole("dialog")).toContainText("此处暂无地图故事");
  await page.keyboard.press("Escape");
  await expect(page.locator("h1")).toHaveText("从哈兰再出发");
  await page.keyboard.press("Escape");
  await expect(page.locator(".stop[aria-current]")).toContainText("哈兰");
});

test("旧收藏只保留合法且不重复的 ID，损坏数据不影响打开图集", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem(
      "atlas:saved",
      JSON.stringify([
        "abraham",
        "constructor",
        "__proto__",
        ["amos-7"],
        null,
        "abraham",
        "missing",
      ]),
    );
  });
  await page.reload();
  await page.getByLabel("我的收藏").click();
  await expect(page.locator(".result")).toHaveCount(1);
  await page.keyboard.press("Escape");
  await page.getByLabel("取消收藏").click();
  expect(await page.evaluate(() => localStorage.getItem("atlas:saved"))).toBe("[]");
});

test("导览不显示无效的路线开关，关闭图层优先于退出导览", async ({ page }) => {
  await page.locator(".study-prompt").click();
  await page.getByLabel("地图图层").click();
  await expect(page.locator(".layers")).toBeVisible();
  await expect(page.locator(".layers")).not.toContainText("人物路线");
  await page.keyboard.press("Escape");
  await expect(page.locator(".layers")).toHaveCount(0);
  await expect(page.locator(".lesson-panel")).toBeVisible();
  await page.getByLabel("退出导览").click();
  await expect(page.locator(".marker")).toHaveCount(6);
});

test.describe("触屏阅读", () => {
  test.use({ hasTouch: true, isMobile: true, viewport: { width: 375, height: 812 } });
  test("横屏地点档案切换分栏不跳回顶部", async ({ page }) => {
    await page.setViewportSize({ width: 667, height: 375 });
    await searchButton(page).tap();
    await category(page, "地点").tap();
    await page.getByLabel("检索").fill("路斯");
    await page.locator(".result").filter({ hasText: "伯特利" }).first().tap();
    const nearby = page.locator(".profile-sections").getByText("附近地点");
    await nearby.scrollIntoViewIfNeeded();
    await nearby.tap();
    await expect(nearby).toHaveAttribute("aria-pressed", "true");
    await expect(nearby).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".result").first()).toBeInViewport();
  });

  test("切换横竖屏后详情与控件互不遮挡，收放面板不丢站次", async ({ page }) => {
    await page.getByLabel("第2站 哈兰").tap();
    for (const [width, height] of [
      [375, 812],
      [667, 375],
      [568, 320],
      [320, 568],
    ]) {
      await page.setViewportSize({ width, height });
      await expect(page.getByLabel("使用指南")).toBeInViewport({ ratio: 1 });
      await expect(page.locator(".itinerary")).toBeInViewport({ ratio: 1 });
      await page.getByLabel("放大").tap();
      await page.getByLabel("显示完整旅程").tap();
      await expect(page.locator(".marker.active")).toBeInViewport({ ratio: 1 });
      await page.getByLabel("收起旅程").tap();
      await page.getByLabel("展开旅程").tap();
      await expect(page.locator("h1")).toHaveText("从哈兰再出发");
    }
  });

  test("双指缩放后单指继续平移，不打开地点或改变页面比例", async ({ page }) => {
    const rect = (await page.locator(".map-window").boundingBox())!;
    const map = page.locator(".terrain img");
    const before = (await map.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const y = rect.y + rect.height / 2;
    const touch = (x: number, id: number) => ({ x, id, y });
    for (const r of [30, 42, 52, 60]) {
      await cdp.send("Input.dispatchTouchEvent", {
        type: r === 30 ? "touchStart" : "touchMove",
        touchPoints: [touch(180 - r, 1), touch(180 + r, 2)],
      });
    }
    await expect
      .poll(async () => (await map.boundingBox())!.width)
      .toBeGreaterThan(before.width * 1.75);
    const zoomed = (await map.boundingBox())!;
    // Omitting a contact from touchMove leaves it down; lift only finger 2.
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [touch(240, 2)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [touch(159, 1)] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await cdp.detach();
    await expect.poll(async () => (await map.boundingBox())!.x).toBeGreaterThan(zoomed.x + 30);
    expect((await map.boundingBox())!.width).toBeCloseTo(zoomed.width, 0);
    await expect(page.getByRole("dialog")).toHaveCount(0);
    expect(await page.evaluate(() => window.visualViewport?.scale)).toBe(1);
  });
});
