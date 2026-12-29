import { expect, test } from "@playwright/test";

for (const mode of [
  { name: "desktop", width: 1440, reduced: "no-preference", animated: true },
  { name: "mobile", width: 390, reduced: "no-preference", animated: false },
  { name: "reduced motion", width: 1440, reduced: "reduce", animated: false },
] as const) {
  test(`${mode.name}: the memorial entry preserves navigation and respects motion settings`, async ({ page }) => {
    await page.setViewportSize({ width: mode.width, height: 900 });
    await page.emulateMedia({ reducedMotion: mode.reduced });
    await page.addInitScript(() => {
      const animate = Element.prototype.animate;
      Element.prototype.animate = function (...args) {
        const result = animate.apply(this, args);
        if (result.id === "uor-desktop-page-entry") document.documentElement.dataset.uorRouteMotion = "yes";
        return result;
      };
    });
    await page.goto("/");
    await page.getByRole("button", { name: "Apenas essenciais" }).first().click();
    const entry = page.locator('.memorial-shell a[href="/inicio"]:visible').first();
    await expect(entry).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-uor-route-motion", "yes");
    await entry.click();
    await expect(page).toHaveURL(/\/inicio(?:[?#]|$)/);
    if (mode.animated) await expect(page.locator("html")).toHaveAttribute("data-uor-route-motion", "yes");
    else await expect(page.locator("html")).not.toHaveAttribute("data-uor-route-motion", "yes");
    await expect(page.locator(".memorial-shell")).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(/\/$/);
  });
}
