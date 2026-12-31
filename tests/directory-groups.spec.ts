import { expect, test } from "@playwright/test";

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await page.getByTitle("圣经目录", { exact: true }).click();
});

test("目录分组计数，地点、人物和故事各自打开对应内容", async ({ page }) => {
  const results = page.locator(".catalog-results");
  await expect(results.getByRole("heading")).toHaveText([
    "地点5",
    "人物3",
    "故事5",
  ]);
  const places = results.getByRole("region", { name: "地点" });
  const people = results.getByRole("region", { name: "人物" });
  const stories = results.getByRole("region", { name: "故事" });
  await expect(places.locator("h4 .lucide-map-pin")).toBeVisible();
  await expect(people.locator("h4 .lucide-users")).toBeVisible();
  await expect(stories.locator("h4 .lucide-book-open")).toBeVisible();

  await places.getByRole("button", { name: "哈兰" }).click();
  await expect(page.locator(".place-banner h3")).toHaveText("哈兰");
  await page.getByRole("button", { name: "返回圣经目录" }).click();
  await people.getByRole("button", { name: "亚伯拉罕" }).click();
  await expect(page.getByRole("dialog").locator("h2")).toHaveText("亚伯拉罕");
  await page.getByRole("button", { name: "返回圣经目录" }).click();
  await stories.getByRole("button", { name: /示剑的橡树/ }).click();
  await expect(page.locator("h1")).toHaveText("示剑的橡树");
});

test("空组不占位，未收录章节保留导读和跳转入口", async ({ page }) => {
  const search = page.getByLabel("查找书卷或章节");
  const groups = page.locator(".catalog-results section h4");
  await search.fill("哈巴谷书2:3");
  await expect(groups).toHaveText(["人物1", "故事1"]);
  await expect(page.locator(".catalog-story")).toContainText("未定位");
  await search.fill("诗篇137");
  await expect(groups).toHaveText(["地点2", "故事1"]);
  await search.fill("雅各书2");
  await expect(groups).toHaveText(["故事1"]);
  await search.fill("创1");
  await expect(groups).toHaveCount(0);
  await expect(page.locator(".book-guide p")).toBeVisible();
  await page.getByRole("button", { name: "跳至已收录章节" }).click();
  await expect(page.getByRole("region", { name: "故事" })).toBeVisible();
});

for (const [width, height] of [
  [1280, 720],
  [390, 844],
  [360, 740],
]) {
  test.describe(`${width}px 全卷目录`, () => {
    test.use({ viewport: { width, height } });
    test("首则故事可见，地点和人物独立展开，切换章节后复位", async ({
      page,
    }) => {
      if (width < 660) await page.getByText("全部书卷 · 搜索章节").click();
      const search = page.getByLabel("查找书卷或章节");
      await search.fill("使徒行传");
      await search.press("Enter");
      const results = page.locator(".catalog-results");
      await expect(results.getByRole("heading")).toHaveText([
        "地点45",
        "人物18",
        "故事77",
      ]);
      const first = results.locator(".catalog-story").first();
      await expect(first).toBeInViewport({ ratio: 1 });
      const rome = results.getByRole("button", { name: "罗马", exact: true });
      await expect(rome).toBeHidden();
      await results.getByRole("button", { name: "展开地点" }).click();
      await expect(rome).toBeVisible();
      await results.getByRole("button", { name: "收起地点" }).click();
      await results.getByRole("button", { name: "展开人物" }).click();
      await expect(rome).toBeHidden();
      await expect(
        results.getByRole("button", { name: /^约翰 · / }),
      ).toHaveCount(2);
      expect(
        await results.evaluate((el) => el.scrollWidth - el.clientWidth),
      ).toBe(0);
      await page.getByLabel("使徒行传第16章", { exact: true }).click();
      await page.getByRole("button", { name: "全卷", exact: true }).click();
      await expect(
        results.getByRole("button", { name: "展开人物" }),
      ).toBeVisible();
      await expect(first).toBeInViewport({ ratio: 1 });
    });
  });
}
