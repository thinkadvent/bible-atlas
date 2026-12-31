import { expect, test, type Page } from "@playwright/test";

const button = (page: Page, name: string) =>
  page.getByRole("button", { name, exact: true });

async function lookup(page: Page, text: string) {
  await button(page, "搜索").click();
  await page.getByLabel("检索", { exact: true }).fill(text);
}

async function expectMap(page: Page, title: string, places: string[]) {
  await expect(page.locator("h1")).toHaveText(title);
  await expect(page.locator(".marker")).toHaveCount(places.length);
  for (const place of places)
    await expect(button(page, `查看${place}地点档案`)).toBeVisible();
  await expect(page.locator(".overlay path")).toHaveCount(0);
}

async function expectCatalog(page: Page, title: string) {
  await expect(
    page.locator(".catalog-heading").getByText(title, { exact: true }),
  ).toBeVisible();
}

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
});

test("全角节段检索合并地名，返回目录可切换单节与全章", async ({
  page,
}) => {
  await page.getByLabel("第2站 哈兰").click();
  await lookup(page, "徒１６：１１～１５");
  const range = "使徒行传 16:11–15";
  await expect(button(page, `打开圣经目录 · ${range}`)).toBeVisible();
  await button(page, `在地图中查看 · ${range}`).click();
  await expectMap(page, range, [
    "特罗亚",
    "撒摩特喇",
    "尼亚波利",
    "腓立比",
    "推雅推喇",
  ]);
  await button(page, "返回圣经目录").click();
  await expectCatalog(page, range);
  const verse = page.getByLabel("选择节号", { exact: true });
  await verse.selectOption("14");
  await expectCatalog(page, "使徒行传 16:14");
  await verse.selectOption("");
  await expectCatalog(page, "使徒行传 16 章");
  await verse.selectOption("14");
  const map = page.locator(".directory .catalog-map");
  await expect(map).toHaveAccessibleName("在地图中查看");
  await map.click();
  await expectMap(page, "使徒行传 16:14", ["推雅推喇", "腓立比"]);
});

test("单节地图含籍贯与故事地点，标记和笔记刷新后可从收藏回查", async ({
  page,
}) => {
  await lookup(page, "徒16:14");
  const ref = "使徒行传 16:14";
  await expect(button(page, `打开圣经目录 · ${ref}`)).toBeVisible();
  const places = page.getByRole("region", { name: "地点", exact: true });
  await expect(places.getByRole("button", { name: /推雅推喇/ })).toContainText("地名提及");
  await expect(places.getByRole("button", { name: /腓立比/ })).toContainText("故事关联");
  await button(page, `在地图中查看 · ${ref}`).click();
  await expectMap(page, ref, ["推雅推喇", "腓立比"]);
  await button(page, "返回圣经目录").click();
  await expectCatalog(page, ref);
  await button(page, `标记 · ${ref}`).click();
  const chapter = button(page, "使徒行传第16章");
  await expect(chapter.locator(".index-mark")).toBeVisible();
  await chapter.click();
  await expectCatalog(page, "使徒行传 16 章");
  await page.locator(".chapter-marks").getByRole("button", { name: "第 14 节", exact: true }).click();
  await expectCatalog(page, ref);
  await button(page, `写笔记 · 经节 · ${ref}`).click();
  const note = "区分籍贯和听道地点";
  await page.getByLabel("研读笔记").fill(note);
  await button(page, "保存笔记").click();
  await page.reload();
  await button(page, "我的收藏").click();
  await expect(button(page, `打开经节 · ${ref}`)).toContainText(note);
  await button(page, `打开经节 · ${ref}`).click();
  await expectCatalog(page, ref);
  await expect(page.getByLabel("选择节号")).toHaveValue("14");
  await button(page, `取消标记 · ${ref}`).click();
  await expect(button(page, `标记 · ${ref}`)).toBeVisible();
  await expect(chapter.locator(".index-mark")).toHaveCount(0);
  await expect(page.locator(".chapter-marks")).toHaveCount(0);
  await button(page, `编辑笔记 · 经节 · ${ref}`).click();
  await expect(page.getByLabel("研读笔记")).toHaveValue(note);
});

test("旧收藏中的经节范围和笔记可回查，不与单节标记混淆", async ({ page }) => {
  await page.evaluate(() => {
    localStorage.setItem("atlas:saved", JSON.stringify(["abraham"]));
    localStorage.setItem("atlas:notebook:v1", JSON.stringify([{
      target: {
        kind: "passage",
        selection: { book: "acts", chapter: 16, verse: 12, through: 15 },
      },
      saved: true,
      note: "原节段笔记",
    }]));
  });
  await page.reload();
  await button(page, "我的收藏").click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toContainText("亚伯拉罕的旅程");
  const range = "使徒行传 16:12–15";
  const entry = button(page, `打开经节 · ${range}`);
  await expect(entry).toContainText("原节段笔记");
  await entry.click();
  await expectCatalog(page, range);
  await expect(button(page, `取消标记 · ${range}`)).toBeVisible();
  await page.getByLabel("选择节号").selectOption("12");
  await expectCatalog(page, "使徒行传 16:12");
  await button(page, "标记 · 使徒行传 16:12").click();
  await page.reload();
  await lookup(page, "徒16:14");
  const marks = page.getByRole("region", { name: "我的标记" });
  await expect(marks.getByRole("button")).toHaveCount(1);
  await expect(marks).not.toContainText("原节段笔记");
  await marks.getByRole("button", { name: range }).click();
  await expectCatalog(page, range);
  await button(page, "返回搜索").click();
  await page.getByLabel("检索").fill("徒16");
  await expect(marks.getByRole("button")).toHaveCount(2);
  await page.keyboard.press("Escape");
  await button(page, "我的收藏").click();
  await expect(entry).toContainText("原节段笔记");
  await expect(button(page, "打开经节 · 使徒行传 16:12")).toBeVisible();
});

test("手机横屏演变控制保持单行，关闭目录后仍是同一幅地图", async ({ page }) => {
  await page.setViewportSize({ width: 568, height: 320 });
  await page.getByLabel("播放历史演变").click();
  await page.getByLabel("暂停历史演变").click();
  const controls = page.locator(".era-panel .playback button");
  await expect(controls).toHaveCount(2);
  for (const button of await controls.all()) {
    await expect(button).toBeInViewport({ ratio: 1 });
    expect(
      await button.evaluate((el) => el.scrollHeight <= el.clientHeight),
    ).toBe(true);
  }
  await controls.last().click();
  const title = page.locator(".era-panel h1");
  const period = await title.innerText();
  await button(page, "查看圣经目录").click();
  await expect(page.locator(".catalog-heading")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(title).toHaveText(period);
  await expect(page.locator(".chronology")).toBeVisible();
});

test("检索仅查图集与经节索引，拒绝越界节号", async ({ page }) => {
  await lookup(page, "吕底亚");
  const dialog = page.getByRole("dialog");
  await expect(dialog.getByRole("region", { name: "人物", exact: true })).toContainText("吕底亚");
  await expect(button(page, "正文")).toHaveCount(0);
  await expect(dialog.getByRole("region", { name: "经文正文" })).toHaveCount(0);
  await page.getByLabel("检索").fill("徒16:12-999");
  await expect(dialog).toContainText("未找到相关内容");
  await expect(dialog.getByRole("button", { name: /^(打开圣经目录|在地图中查看) ·/ })).toHaveCount(0);
  await page.getByLabel("检索").fill("哈2:3");
  await expect(button(page, "打开圣经目录 · 哈巴谷书 2:3")).toBeVisible();
  await expect(button(page, "在地图中查看 · 哈巴谷书 2:3")).toHaveCount(0);
  await page.getByLabel("检索").fill("徒8:37");
  await button(page, "打开圣经目录 · 使徒行传 8:37").click();
  await expectCatalog(page, "使徒行传 8:37");
  await expect(page.getByLabel("选择节号")).toHaveValue("37");
});

test("无地图故事的经节不显示地图入口，仍可标记、回查和取消", async ({ page }) => {
  await lookup(page, "创1:1");
  const ref = "创世记 1:1";
  await expect(button(page, `在地图中查看 · ${ref}`)).toHaveCount(0);
  await button(page, `打开圣经目录 · ${ref}`).click();
  await expectCatalog(page, ref);
  await expect(page.getByRole("dialog")).toContainText("此处暂无地图故事");
  await expect(page.locator(".directory .catalog-map")).toHaveCount(0);
  await button(page, `标记 · ${ref}`).click();
  await page.reload();
  await button(page, "我的收藏").click();
  const entry = button(page, `打开经节 · ${ref}`);
  await entry.click();
  await expectCatalog(page, ref);
  await button(page, `取消标记 · ${ref}`).click();
  await page.reload();
  await button(page, "我的收藏").click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(entry).toHaveCount(0);
});

test("仅有地名索引时仍能查看地图；过滤故事后查空章不隐藏所选章", async ({ page }) => {
  await lookup(page, "创10:11");
  await button(page, "在地图中查看 · 创世记 10:11").click();
  await expectMap(page, "创世记 10:11", ["尼尼微"]);
  await expect(page.locator(".indexed-places")).toContainText("暂无故事");
  await expect(page.locator(".stop")).toHaveCount(0);
  await button(page, "返回圣经目录").click();
  await button(page, "仅看有故事的章").click();
  const input = page.getByLabel("查找书卷或章节");
  await input.fill("诗119:176");
  await input.press("Enter");
  await expect(button(page, "诗篇第119章")).toHaveAttribute("aria-pressed", "true");
  await expect(button(page, "诗篇第119章")).toBeInViewport();
  await expect(page.getByLabel("选择节号")).toHaveValue("176");
  await input.fill("诗119:177");
  await expect(page.locator(".reference-actions")).toHaveCount(0);
});

test("窄屏地名档案按完整节段回查，从单节查看人物再返回地图", async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await lookup(page, "徒16:12");
  await button(page, "在地图中查看 · 使徒行传 16:12").click();
  await expectMap(page, "使徒行传 16:12", ["尼亚波利", "腓立比"]);
  await button(page, "查看腓立比地点档案").click();
  const event = page.locator('[data-story="lydia-riverside"]');
  await event.getByRole("button", { name: "查目录 · 使徒行传 16:12–15", exact: true }).click();
  await expectCatalog(page, "使徒行传 16:12–15");
  await page.getByLabel("选择节号").selectOption("14");
  await expectCatalog(page, "使徒行传 16:14");
  await button(page, "展开人物").click();
  const people = page.getByRole("region", { name: "人物", exact: true });
  await people.getByRole("button", { name: "吕底亚", exact: true }).click();
  await expect(page.getByRole("dialog").locator("h2")).toHaveText("吕底亚");
  await page.getByRole("dialog").getByRole("button", { name: "返回圣经目录", exact: true }).click();
  await expectCatalog(page, "使徒行传 16:14");
  await button(page, "在地图中查看").click();
  await expectMap(page, "使徒行传 16:14", ["推雅推喇", "腓立比"]);
  expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
});

async function openSevenChurches(page: Page) {
  const menu = page.getByTitle("旅程与专题", { exact: true });
  const dialog = page.getByRole("dialog");
  const categories = dialog.getByRole("group", { name: "地图类别", exact: true });
  await menu.click();
  await expect(categories.getByRole("button", { name: "旅程", exact: true, pressed: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /亚伯拉罕的旅程/ })).toBeVisible();
  await categories.getByRole("button", { name: "专题", exact: true }).click();
  await dialog.getByRole("button", { name: /拔摩岛与亚细亚七教会/ }).click();
  await expect(page.locator("h1")).toHaveText("拔摩岛与亚细亚七教会");
  return { menu, dialog, categories };
}

test("重开地图类别默认显示当前专题，可切回旅程查看往返站次", async ({ page }) => {
  const { menu, dialog, categories } = await openSevenChurches(page);
  await menu.click();
  await expect(categories.getByRole("button", { name: "专题", exact: true, pressed: true })).toBeVisible();
  await expect(dialog.getByRole("button", { name: /拔摩岛与亚细亚七教会/ })).toBeVisible();
  await categories.getByRole("button", { name: "旅程", exact: true }).click();
  await dialog.getByRole("button", { name: /拿俄米离乡与归回/ }).click();
  await expect(page.locator("h1")).toHaveText("拿俄米离乡与归回");
  await expect(page.locator(".stop b")).toHaveText(["伯利恒", "摩押地", "伯利恒"]);
});

test("七教会专题无航线，跨时期播放跟随事件；历史演变可以暂停、逐幅对读", async ({
  page,
}) => {
  const { menu, dialog } = await openSevenChurches(page);
  await expect(page.locator(".marker")).toHaveCount(8);
  await expect(page.locator(".overlay path")).toHaveCount(0);
  await menu.click();
  await dialog.getByRole("button", { name: /从王城到两个王国/ }).click();
  await page.getByText("播放专题").click();
  await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
    "联合王国",
  );
  for (let i = 0; i < 3; i++)
    await page.getByLabel("下一则", { exact: true }).click();
  await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
    "王国分裂",
  );
  await page.getByLabel("播放历史演变").click();
  const panel = page.getByLabel("历史演变", { exact: true });
  await expect(panel).toContainText("播放中");
  await expect(panel.locator("h1")).toHaveText("被掳时期", { timeout: 10000 });
  await page.getByLabel("暂停历史演变").click();
  await panel.getByText("下一幅").click();
  await expect(panel.locator("h1")).toHaveText("归回重建");
  await expect(panel).toContainText("已停");
  await panel.getByRole("button", { name: "查看圣经目录", exact: true }).click();
  await expect(page.locator(".catalog-heading")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(panel.locator("h1")).toHaveText("归回重建");
  await expect(panel).toContainText("已停");
  await page.getByLabel("退出历史演变").click();
  await expect(panel).toHaveCount(0);
});
