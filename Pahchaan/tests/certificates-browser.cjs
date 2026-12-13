/* eslint-disable @typescript-eslint/no-require-imports */
module.exports = async function ({
  browser,
  base,
  db,
  test,
  assert,
  password,
}) {
  const fs = require("node:fs"),
    path = require("node:path"),
    { ObjectId } = require("mongodb");
  const admin = await db.collection("users").insertOne({
    email: "bharatvicky90@gmail.com",
    normalizedEmail: "bharatvicky90@gmail.com",
    name: "Certificate administrator",
    emailVerified: new Date(),
    passwordHash: await require("bcrypt").hash(password, 12),
    sessionVersion: 1,
    createdAt: new Date(),
  });
  const context = await browser.newContext(),
    page = await context.newPage(),
    anonymous = await browser.newContext(),
    verifier = await anonymous.newPage();
  let record;
  try {
    await test("BROWSER certificate studio requires login and permits the designated administrator", async () => {
      await verifier.goto(base + "/certificates");
      await verifier.waitForURL("**/login?**");
      assert.equal(
        (await verifier.request.get(base + "/api/certificates")).status(),
        401,
      );
      await page.goto(base + "/login?callbackUrl=%2Fpahchaan%2Fcertificates");
      await page.locator("#auth-email").fill("bharatvicky90@gmail.com");
      await page.locator("#auth-password").fill(password);
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await page.waitForURL("**/certificates");
      await page
        .getByRole("heading", { name: "Issue a certificate", exact: true })
        .waitFor();
    });
    await test("BROWSER certificate preview issues matching PNG and PDF downloads", async () => {
      await page.setViewportSize({ width: 1440, height: 1000 });
      await page
        .locator("input[type=file]")
        .setInputFiles(
          path.join(__dirname, "../docs/test-results/certificate-fixture.png"),
        );
      await page
        .getByLabel("Recipient’s full name", { exact: true })
        .fill("Test Recipient");
      await page
        .getByLabel("Certificate ID", { exact: true })
        .fill("TY/TEST/BROWSER/1");
      await page
        .getByLabel("Role / programme", { exact: true })
        .fill("Test Intern");
      for (const [label, value] of [
        ["Start date", "2026-08-04"],
        ["End date", "2026-11-04"],
        ["Issue date", "2026-11-16"],
      ])
        await page.getByLabel(label, { exact: true }).fill(value);
      await page
        .getByRole("button", { name: "Generate preview", exact: true })
        .click();
      await page
        .getByRole("button", {
          name: "Confirm & issue certificate",
          exact: true,
        })
        .waitFor();
      await page.screenshot({
        path: path.join(
          __dirname,
          "../docs/test-results/certificate-studio.png",
        ),
        fullPage: true,
      });
      const responsePromise = page.waitForResponse(
        (r) =>
          r.url().endsWith("/api/certificates") &&
          r.request().method() === "POST",
      );
      await page
        .getByRole("button", {
          name: "Confirm & issue certificate",
          exact: true,
        })
        .click();
      const response = await responsePromise;
      assert.equal(response.status(), 201);
      record = await response.json();
      await page.getByText("ISSUED SUCCESSFULLY", { exact: true }).waitFor();
      for (const format of ["PNG", "PDF"]) {
        const artifact = await page.request.get(
          base +
            `/api/certificates/files/${record.token}?format=${format.toLowerCase()}`,
        );
        assert.equal(artifact.status(), 200, await artifact.text());
        assert(
          artifact.headers()["content-disposition"].startsWith("attachment"),
        );
        const [download] = await Promise.all([
          page.waitForEvent("download"),
          page
            .getByRole("link", { name: "Download " + format, exact: true })
            .first()
            .click(),
        ]);
        assert.equal(await download.failure(), null);
        assert(
          download.suggestedFilename().endsWith("." + format.toLowerCase()),
        );
      }
      const stored = await db
        .collection("certificates")
        .findOne({ _id: new ObjectId(record.id) });
      assert(stored);
      assert.equal(stored.createdBy, admin.insertedId.toString());
    });
    await test("BROWSER QR destination publicly shows the official certificate on desktop and mobile", async () => {
      await verifier.setViewportSize({ width: 1440, height: 1000 });
      const response = await verifier.goto(record.verificationUrl);
      assert.equal(response.status(), 200);
      assert(response.headers()["x-robots-tag"].includes("noindex"));
      assert.equal(response.headers()["referrer-policy"], "no-referrer");
      await verifier
        .getByRole("heading", { name: "Achievement, on record.", exact: true })
        .waitFor();
      assert(
        await verifier
          .getByRole("img", {
            name: "Official TalentYug certificate for Test Recipient",
          })
          .evaluate((img) => img.complete && img.naturalWidth > 0),
      );
      await verifier.screenshot({
        path: path.join(
          __dirname,
          "../docs/test-results/certificate-verification.png",
        ),
        fullPage: true,
      });
      await verifier.setViewportSize({ width: 390, height: 844 });
      assert(
        await verifier.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth,
        ),
      );
      await verifier.screenshot({
        path: path.join(
          __dirname,
          "../docs/test-results/certificate-verification-mobile.png",
        ),
        fullPage: true,
      });
      assert.equal(
        (await verifier.request.get(base + "/api/certificates")).status(),
        401,
      );
    });
    await test("BROWSER certificate revocation changes QR status and blocks anonymous artifact downloads", async () => {
      await page
        .getByRole("button", { name: "Revoke certificate", exact: true })
        .click();
      await page
        .getByLabel("Internal reason (not shown publicly)", { exact: true })
        .fill("Replaced test certificate");
      await page
        .getByRole("button", { name: "Confirm revocation", exact: true })
        .click();
      await page.getByText("REVOKED", { exact: true }).waitFor();
      await verifier.reload();
      await verifier
        .getByRole("heading", {
          name: "This certificate has been revoked.",
          exact: true,
        })
        .waitFor();
      assert.equal(await verifier.locator("img").count(), 0);
      for (const format of ["png", "pdf"])
        assert.equal(
          (
            await verifier.request.get(
              base +
                `/api/certificate-verification/${record.token}?format=${format}`,
            )
          ).status(),
          404,
        );
      assert(
        !(await verifier.locator("body").innerText()).includes(
          "Replaced test certificate",
        ),
      );
    });
    await test("BROWSER revoked certificates require typed deletion confirmation and can be reissued with a new QR", async () => {
      await page
        .getByRole("button", { name: "Delete certificate", exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      const confirm = dialog.getByRole("button", {
        name: "Permanently delete",
        exact: true,
      });
      assert(await confirm.isDisabled());
      await page.locator("#delete-certificate-confirmation").fill("wrong");
      assert(await confirm.isDisabled());
      await page
        .locator("#delete-certificate-confirmation")
        .fill(record.certificateId);
      await page.screenshot({
        path: path.join(
          __dirname,
          "../docs/test-results/certificate-delete-confirmation.png",
        ),
        fullPage: true,
      });
      await dialog.getByRole("button", { name: "Cancel", exact: true }).click();
      assert(
        await db
          .collection("certificates")
          .findOne({ _id: new ObjectId(record.id) }),
      );
      await page
        .getByRole("button", { name: "Delete certificate", exact: true })
        .click();
      await page
        .locator("#delete-certificate-confirmation")
        .fill(record.certificateId);
      const deleted = page.waitForResponse(
        (r) =>
          r.request().method() === "DELETE" &&
          r.url().endsWith("/api/certificates/" + record.id),
      );
      await page
        .getByRole("button", { name: "Permanently delete", exact: true })
        .click();
      assert.equal((await deleted).status(), 200);
      await page
        .getByText("No certificates issued yet.", { exact: true })
        .waitFor();
      const oldToken = record.token;
      assert.equal(
        (
          await verifier.request.get(
            base + "/api/certificate-verification/" + oldToken,
          )
        ).status(),
        404,
      );
      const issued = page.waitForResponse(
        (r) =>
          r.request().method() === "POST" &&
          r.url().endsWith("/api/certificates"),
      );
      await page
        .getByRole("button", {
          name: "Confirm & issue certificate",
          exact: true,
        })
        .click();
      const replacementResponse = await issued;
      assert.equal(replacementResponse.status(), 201);
      record = await replacementResponse.json();
      assert.notEqual(record.token, oldToken);
      assert.equal(record.certificateId, "TY/TEST/BROWSER/1");
    });
  } finally {
    if (record)
      await db
        .collection("certificates")
        .deleteOne({ _id: new ObjectId(record.id) });
    await db.collection("users").deleteOne({ _id: admin.insertedId });
    await context.close();
    await anonymous.close();
  }
};
