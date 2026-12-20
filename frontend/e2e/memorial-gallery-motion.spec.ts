import { expect, test, type Page } from "@playwright/test";

async function openGallery(page: Page) {
  await page.goto("/");
  await page.getByRole("button", { name: "Apenas essenciais" }).first().click();
  await page.locator('a[href^="/galeria?foto="]:visible').first().click();
  await expect(page).toHaveURL(/\/galeria/);
  await expect(page.locator(".m-stage-copy b")).not.toBeEmpty();
}

test("desktop: animates entry, both photo directions and the full viewer", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await openGallery(page);
  await expect(page.locator(".m-stage")).toHaveCSS("animation-name", "mStage");
  const caption = page.locator(".m-stage-copy b");
  const original = await caption.innerText();
  await page.getByRole("button", { name: "Próxima fotografia" }).click();
  await expect(caption).not.toHaveText(original);
  await expect(page.locator('.m-stage-layer[data-gallery-reveal="next"]')).toHaveCSS("animation-name", "mGalleryReveal");
  await page.getByRole("button", { name: "Fotografia anterior" }).click();
  await expect(caption).toHaveText(original);
  await expect(page.locator('.m-stage-layer[data-gallery-reveal="previous"]')).toHaveCSS("animation-name", "mGalleryReveal");
  await page.getByRole("button", { name: /Ampliar fotografia/ }).click();
  const dialog = page.getByRole("dialog");
  await expect(dialog).toBeVisible();
  await expect(dialog.locator(".m-viewer-photo")).toHaveCSS("animation-name", "mZoom");
  await page.keyboard.press("ArrowRight");
  await expect(dialog.locator('img[data-gallery-reveal="next"]')).toHaveCSS("animation-name", "mGalleryReveal");
  await expect(dialog.locator(".m-viewer-previous")).toHaveCount(0);
  await page.keyboard.press("Escape");
  await expect(dialog).toHaveCount(0);
});

test("desktop: honours reduced motion while photo controls still work", async ({ page }) => {
  await page.setViewportSize({ width: 1366, height: 900 });
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openGallery(page);
  await expect(page.locator(".m-stage")).toHaveCSS("animation-name", "none");
  const caption = page.locator(".m-stage-copy b");
  const original = await caption.innerText();
  await page.getByRole("button", { name: "Próxima fotografia" }).click();
  await expect(caption).not.toHaveText(original);
  await expect(page.locator(".m-stage-layer[data-gallery-reveal]")).toHaveCSS("animation-name", "none");
});