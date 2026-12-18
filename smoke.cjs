const { chromium } = require("playwright");
const assert = require("node:assert/strict");
(async () => {
  const b = await chromium.launch({ channel: "chrome" });
  try {
    const p = await b.newPage({ viewport: { width: 1366, height: 860 } });
    p.setDefaultTimeout(7500);
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    const go = async (s) => {
      await p
        .locator('a[href="#' + s + '"]')
        .first()
        .click();
      await p.waitForURL("**/#" + s);
      await p
        .locator("main h1")
        .filter({
          hasText: {
            datasets: "Datasets",
            settings: "Settings",
            new: "New experiment",
            compare: "Model comparisons",
            connect: "API integrations",
            dashboard: "Dashboard",
            experiments: "Experiments",
            docs: "Documentation",
          }[s],
        })
        .waitFor();
    };
    const shot = async (n) => {
      await p.evaluate(() => document.fonts.ready);
      await p.screenshot({ path: "screens/" + n + ".png" });
    };
    await p.goto("http://127.0.0.1:8767");
    await p.locator(".hero").waitFor();
    await shot("home");
    await go("dashboard");
    await p.locator(".history").first().waitFor();
    await shot("dashboard");
    await p.getByRole("button", { name: "Latency", exact: true }).click();
    await p.locator(".plot svg").waitFor();
    await go("connect");
    await p.locator("[name=model]").fill("fake-model");
    await p.route("https://mock.invalid/**", (route) =>
      route.fulfill({
        json: { choices: [{ message: { content: "Billing" } }] },
      }),
    );
    await p
      .locator("[name=endpoint]")
      .fill("https://mock.invalid/v1/chat/completions");
    p.once("dialog", (dialog) => dialog.accept());
    await p.getByText("Review requests").click();
    await p.locator(".matrix").first().waitFor();
    await p.locator(".matrix button").first().click();
    await p.locator("article pre").first().waitFor();
    await go("experiments");
    await p.locator(".history").filter({ hasText: "Sample" }).first().click();
    await p.getByText("Failed only").click();
    await p.locator("summary").first().click();
    await p.getByText("Expected", { exact: true }).first().waitFor();
    await go("docs");
    await p.locator(".docs").waitFor();
    await go("settings");
    await p.locator("[name=name]").fill("QA profile");
    await p.locator("form button").click();
    await p.getByText(/QA profile/).waitFor();
    await go("datasets");
    await p.locator("[name=name]").fill("QA data");
    await p.locator("form button").click();
    await p.locator("summary").filter({ hasText: "QA data" }).waitFor();
    await go("new");
    await p.locator(".choice").filter({ hasText: "Replay" }).click();
    await p.locator("form button").click();
    await p.getByText(/Complete · 2/).waitFor();
    await go("compare");
    await p.locator("form select").first().selectOption("3");
    await p.locator("form button").click();
    await p.getByText(/Running ·/).waitFor();
    await p.getByText(/Complete · 32/).waitFor({ timeout: 18000 });
    assert.equal(await p.locator("tbody tr").count(), 2);
    for (const ext of ["CSV", "JSON"]) {
      const dl = p.waitForEvent("download");
      await p.getByText(ext, { exact: true }).click();
      const file = await (await dl).path();
      const body = require("fs").readFileSync(file, "utf8");
      assert.equal(
        ext === "JSON"
          ? JSON.parse(body).results.length
          : body.trim().split("\n").length - 1,
        32,
      );
    }
    await p.reload();
    await p.getByText(/Complete · 32/).waitFor();
    await p.setViewportSize({ width: 390, height: 844 });
    for (const page of [
      "dashboard",
      "experiments",
      "datasets",
      "compare",
      "settings",
      "docs",
      "new",
      "",
    ]) {
      await p.goto("http://127.0.0.1:8767/#" + page);
      await p.waitForTimeout(180);
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        page,
      );
    }
    await shot("mobile");
    assert.deepEqual(errors, []);
    console.log("Browser smoke suite passed");
  } finally {
    await b.close();
  }
})();
