import { expect, test } from "@playwright/test";

test("NEIC mobile accepts a gallery image and retains camera and consent", async ({ page, context, baseURL }) => {
  await context.addCookies([{ name: "uor_session_hint", value: "1", url: baseURL! }]);
  await page.route("**/api/**", async route => {
    const path = new URL(route.request().url()).pathname;
    if (path.endsWith("/auth/admin/access")) return route.fulfill({ json: {} });
    if (path.endsWith("/team-credentials/admin/session-profile")) return route.fulfill({ json: {
      requiresCompletion: true, student: { name: "Utilizador Teste", phone: "900000000" }, member: { team: "Teste", role: "Teste", accessLevel: "Teste" },
    } });
    return route.fulfill({ status: 200, json: {} });
  });
  await page.goto("/admin");
  const essentials = page.getByRole("button", { name: "Apenas essenciais", exact: true });
  // Wait for the asynchronous cookie banner in a fresh browser context.
  await expect(essentials).toBeVisible();
  await essentials.click();
  await expect(essentials).toBeHidden();
  const gallery = page.getByLabel("Escolher da galeria", { exact: true });
  const camera = page.getByLabel("Tirar fotografia", { exact: true });
  await expect(gallery).toBeAttached();
  await expect(camera).toHaveAttribute("capture", "user");
  await expect(gallery).not.toHaveAttribute("capture", /.+/);
  const jpeg = await page.evaluate(() => {
    const canvas = document.createElement("canvas"); canvas.width = 4000; canvas.height = 3000;
    const ctx = canvas.getContext("2d")!; ctx.fillStyle = "#93a5bb"; ctx.fillRect(0, 0, 4000, 3000);
    return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
  });
  await gallery.setInputFiles({ name: "fixture.jpg", mimeType: "image/jpeg", buffer: Buffer.from(jpeg, "base64") });
  const avatar = page.locator(".nucleus-profile-photo img");
  await expect(avatar).toBeVisible();
  await expect.poll(() => avatar.evaluate((img: HTMLImageElement) => Math.max(img.naturalWidth, img.naturalHeight))).toBe(512);
  const submit = page.getByRole("button", { name: /Guardar e entrar/ });
  await expect(submit).toBeDisabled();
  await page.getByLabel("Autorizar uso da fotografia na credencial").check();
  await expect(submit).toBeEnabled();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(1);
});
