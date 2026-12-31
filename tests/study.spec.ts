import { test, expect } from "@playwright/test";
import lessons from "../data/lessons.json" with { type: "json" };
import atlas from "../data/atlas.json" with { type: "json" };
import guides from "../data/book-guides.json" with { type: "json" };
import glossary from "../data/glossary.json" with { type: "json" };

test.beforeEach(async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("h1")).toHaveText("亚伯拉罕的旅程");
});

test("阅读位置可恢复，答错可重试，完成后才记录进度", async ({
  page,
  context,
}) => {
  const lesson = lessons[1];
  await page.locator(".study-prompt").click();
  await expect(page.locator("h1")).toHaveText(lesson.title);
  await page.getByText("下一则").click();
  await page.reload();
  await context.setOffline(true);
  await page.getByTitle("地图导览").click();
  await page.getByText("继续导览").click();
  await expect(page.locator(".marker.active")).toHaveAccessibleName(
    "查看哈兰地点档案",
  );
  await expect(page.locator(".focus")).toContainText(lesson.steps[1].focus);
  await page.getByText("下一则").click();
  await page.getByRole("button", { name: "随堂小测" }).click();
  const answers = page.locator(".quiz>button");
  await answers.nth((lesson.quiz.correct + 1) % 3).click();
  await expect(page.getByRole("status")).toContainText("再想一想");
  await page.getByText("全部主题", { exact: true }).last().click();
  await expect(page.locator(".lessons-title")).toContainText("已完成 0 / 12");
  await page.keyboard.press("Escape");
  await answers.nth(lesson.quiz.correct).click();
  await expect(page.getByRole("status")).toContainText(lesson.quiz.explanation);
  await page.getByLabel("收起导览").click();
  await page.getByLabel("展开导览").click();
  await page.getByText("下一课").click();
  await expect(page.locator("h1")).toHaveText(lessons[2].title);
  await page.getByText("全部主题").click();
  await expect(page.locator(".lessons-title")).toContainText("已完成 1 / 12");
});

test("12 课按故事高亮对应地点，阅读和答题均可离线完成", async ({
  page,
  context,
}) => {
  test.setTimeout(60000);
  await context.setOffline(true);
  await page.getByTitle("地图导览").click();
  await expect(page.locator(".feature-lesson")).not.toHaveCSS(
    "background-image",
    "none",
  );
  await page.locator(".lesson-list button").first().click();
  for (const [idx, lesson] of lessons.entries()) {
    await expect(page.locator("h1")).toHaveText(lesson.title);
    await expect(page.locator(".timeline [aria-pressed=true] b")).toHaveText(
      atlas.periods[idx].name,
    );
    if (lesson.id === "divided") {
      for (const name of ["北国以色列", "南国犹大"]) {
        await expect(
          page.locator(".caption.region").filter({ hasText: name }),
        ).toBeInViewport();
      }
    }
    for (const step of lesson.steps) {
      const row = atlas.stories.find((s) => s.id === step.story)!;
      const site = atlas.places.find((p) => p.id === row.places[0])!;
      await expect(page.locator(".marker.active")).toHaveAccessibleName(
        `查看${site.name}地点档案`,
      );
      await expect(page.locator(".lesson-ref")).toHaveText(row.ref);
      await page.locator(".lesson-controls button").last().click();
    }
    await page.locator(".quiz>button").nth(lesson.quiz.correct).click();
    await expect(page.getByRole("status")).toContainText(
      lesson.quiz.explanation,
    );
    await page.locator(".lesson-controls button").last().click();
  }
  await expect(page.locator(".lessons-title")).toContainText("已完成 12 / 12");
});

test("没有独立故事的章节可以通过本卷导读继续查阅", async ({ page }) => {
  await page.getByTitle("圣经目录").click();
  await page.getByLabel("创世记第1章", { exact: true }).click();
  await expect(page.locator(".book-guide p")).toHaveText(
    guides.genesis.overview,
  );
  await page.locator(".book-guide button").click();
  await expect(page.locator("h1")).toHaveText(
    atlas.stories.find((s) => s.id === guides.genesis.story)!.title,
  );
  await page.locator(".context-terms button").first().click();
  await expect(page.locator(".definition[open] p")).toBeVisible();
});

test("手机快速切换导览时，地图和导读卡不会被焦点移出屏幕", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    hasTouch: true,
    isMobile: true,
    baseURL,
  });
  try {
    await page.goto("/");
    await page.getByTitle("地图导览").tap();
    await page.locator(".lesson-list button").nth(5).tap();
    await page.getByText("下一则").tap();
    await expect(page.locator(".marker.active")).toHaveAccessibleName(
      "查看撒玛利亚地点档案",
    );
    await expect(page.locator(".itinerary")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".marker.active")).toBeInViewport({ ratio: 1 });
    await expect(page.locator(".stage")).toHaveJSProperty("scrollLeft", 0);
    await expect(page.locator(".stage")).toHaveJSProperty("scrollTop", 0);
  } finally {
    await page.close();
  }
});

test("手机触摸：查词、读释义、进入地图并返回原旅程", async ({
  browser,
  baseURL,
}) => {
  const page = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    baseURL,
  });
  try {
    await page.goto("/");
    await page.getByTitle("地图导览").tap();
    await page.getByText("图集小辞典").tap();
    await page.getByText("信仰与生活", { exact: true }).first().tap();
    await page.getByLabel("查找词条").fill("会堂");
    const entry = glossary.find((t) => t.term === "会堂")!;
    await expect(page.locator(".definition[open] p")).toHaveText(
      entry.definition,
    );
    await page.locator(".definition[open] button").tap();
    const title = atlas.stories.find((s) => s.id === entry.story)!.title;
    await expect(page.locator("h1")).toHaveText(title);
    await page.locator(".study-prompt").tap();
    await page.getByLabel("退出导览").tap();
    await expect(page.locator("h1")).toHaveText(title);
    expect(await page.evaluate(() => document.body.scrollWidth)).toBe(375);
  } finally {
    await page.close();
  }
});
