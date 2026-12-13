/* eslint-disable @typescript-eslint/no-require-imports */
module.exports = async function ({
  from,
  db,
  test,
  assert,
  owner,
  setSession,
}) {
  const sharp = require("sharp"),
    fs = require("node:fs"),
    path = require("node:path");
  const { CertificateService: service } = from(
    "application/services/CertificateService.ts",
  );
  const route = from("app/api/certificates/route.ts"),
    publicRoute = from("app/api/certificate-verification/[token]/route.ts"),
    revokeRoute = from("app/api/certificates/[id]/route.ts");
  const details = {
    recipient: "Test Recipient",
    certificateId: "TY/TEST/2026/1",
    role: "Test Intern",
    kind: "Internship",
    startsOn: "2026-08-04",
    endsOn: "2026-11-04",
    issuedOn: "2026-11-16",
    x: 72,
    y: 73,
    size: 11,
  };
  const source = await sharp(
    Buffer.from(
      '<svg width="2700" height="1900"><rect width="100%" height="100%" fill="#fbf5e9"/><rect x="60" y="60" width="2580" height="1780" fill="white" stroke="#174b70" stroke-width="4"/><text x="160" y="240" font-family="sans-serif" font-size="70" fill="#174b70">TalentYug · Certificate of Internship</text><text x="160" y="500" font-size="90">Test Recipient</text><text x="160" y="650" font-size="50">Test Intern · 04 Aug – 04 Nov 2026</text><text x="160" y="1700" font-size="44">TY/TEST/2026/1</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  const req = (body, origin = "http://localhost:3000") =>
    new Request(origin + "/pahchaan/api/certificates", {
      method: "POST",
      headers: { "Content-Type": "application/json", origin },
      body: JSON.stringify(body),
    });
  const admin = {
    user: {
      id: owner.id,
      email: "bharatvicky90@gmail.com",
      emailVerified: true,
    },
  };
  let record;
  try {
    await test("Certificate caption renders from vector paths without any installed font", async () => {
      const { certificateCaption } = from("lib/certificate-caption.ts");
      const svg = certificateCaption(1200, 120);
      assert(!/<text\b|font-family|href=|<image\b/i.test(svg.toString()));
      assert(svg.toString().includes("<path"));
      const caption = await sharp(svg).png().toBuffer();
      fs.mkdirSync(path.join(__dirname, "../docs/test-results"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(
          __dirname,
          "../docs/test-results/certificate-caption-outline.png",
        ),
        caption,
      );
      const { data, info } = await sharp(caption)
        .removeAlpha()
        .raw()
        .toBuffer({ resolveWithObject: true });
      let ink = 0,
        left = info.width,
        right = 0,
        top = info.height,
        bottom = 0;
      for (let y = 0; y < info.height; y++)
        for (let x = 0; x < info.width; x++) {
          if (data[(y * info.width + x) * info.channels] < 100) {
            ink++;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, y);
            bottom = Math.max(bottom, y);
          }
        }
      assert(ink > 5000);
      assert(left > 0 && right < info.width - 1);
      assert(top > 0 && bottom < info.height - 1);
    });
    await test("Certificate issuer denies anonymous, ordinary owners and unverified admin accounts", async () => {
      for (const session of [
        null,
        {
          user: {
            id: owner.id,
            email: "owner@example.com",
            emailVerified: true,
          },
        },
        {
          user: {
            id: owner.id,
            email: "bharatvicky90@gmail.com",
            emailVerified: false,
          },
        },
      ]) {
        setSession(session);
        assert(
          [401, 403].includes(
            (
              await route.GET(
                new Request("http://localhost/pahchaan/api/certificates"),
              )
            ).status,
          ),
        );
        assert([401, 403].includes((await route.POST(req({}))).status));
      }
      setSession(admin);
      assert.equal(
        (await route.POST(req({}, "https://attacker.example"))).status,
        403,
      );
    });
    await test("Certificate preview validates actual image bytes and leaves no issued record", async () => {
      setSession(admin);
      const before = await db.collection("certificates").countDocuments();
      const response = await route.POST(
        req({ source: source.toString("base64"), details, preview: true }),
      );
      assert.equal(response.status, 200);
      assert.equal(response.headers.get("content-type"), "image/png");
      assert.equal(
        await db.collection("certificates").countDocuments(),
        before,
      );
      assert.equal(
        (
          await route.POST(
            req({
              source: Buffer.from("<svg/>").toString("base64"),
              details,
              preview: true,
            }),
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await route.POST(
            req({
              source: source.toString("base64"),
              details: { ...details, x: 95 },
              preview: true,
            }),
          )
        ).status,
        400,
      );
      assert.equal(
        (
          await route.POST(
            req({
              source: source.toString("base64"),
              details: { ...details, endsOn: "2026-02-30" },
              preview: true,
            }),
          )
        ).status,
        400,
      );
    });
    await test("Certificate issuance stores immutable PNG and PDF linked by an unguessable QR", async () => {
      setSession(admin);
      const response = await route.POST(
        req({ source: source.toString("base64"), details }),
      );
      assert.equal(response.status, 201);
      record = await response.json();
      assert(/^[a-f0-9]{64}$/.test(record.token));
      assert(
        record.verificationUrl.endsWith("/pahchaan/verify/" + record.token),
      );
      const png = await service.file(record.token, "png"),
        pdf = await service.file(record.token, "pdf");
      assert.equal((await sharp(png).metadata()).width, 2700);
      assert.equal(pdf.subarray(0, 5).toString(), "%PDF-");
      fs.mkdirSync(path.join(__dirname, "../docs/test-results"), {
        recursive: true,
      });
      fs.writeFileSync(
        path.join(__dirname, "../docs/test-results/certificate-test.png"),
        png,
      );
      fs.writeFileSync(
        path.join(__dirname, "../docs/test-results/certificate-test.pdf"),
        pdf,
      );
      fs.writeFileSync(
        path.join(__dirname, "../docs/test-results/certificate-fixture.png"),
        source,
      );
      fs.writeFileSync(
        path.join(
          __dirname,
          "../docs/test-results/certificate-expected-url.txt",
        ),
        record.verificationUrl,
      );
      assert.equal(
        (await route.POST(req({ source: source.toString("base64"), details })))
          .status,
        409,
      );
      assert.equal(
        await db
          .collection("certificates")
          .countDocuments({ certificateId: details.certificateId }),
        1,
      );
    });
    await test("Public certificate verification needs its exact token and exposes no administrator data", async () => {
      setSession(null);
      const context = { params: Promise.resolve({ token: record.token }) };
      const response = await publicRoute.GET(
        new Request("http://localhost/"),
        context,
      );
      assert.equal(response.status, 200);
      const data = await response.json();
      assert.equal(data.recipient, details.recipient);
      assert.equal(data.status, "active");
      for (const key of [
        "token",
        "createdBy",
        "sourceHash",
        "revocationReason",
        "png",
        "pdf",
      ])
        assert(!(key in data));
      assert(response.headers.get("x-robots-tag").includes("noindex"));
      assert(response.headers.get("cache-control").includes("no-store"));
      assert.equal(response.headers.get("referrer-policy"), "no-referrer");
      assert.equal(
        (
          await publicRoute.GET(
            new Request("http://localhost/?format=png"),
            context,
          )
        ).status,
        200,
      );
      assert.equal(
        (
          await publicRoute.GET(new Request("http://localhost/"), {
            params: Promise.resolve({ token: record.id }),
          })
        ).status,
        404,
      );
      assert.equal(
        (
          await publicRoute.GET(new Request("http://localhost/"), {
            params: Promise.resolve({ token: "a".repeat(64) }),
          })
        ).status,
        404,
      );
    });
    await test("Stored artifact corruption is rejected instead of served as official", async () => {
      const { Binary, ObjectId } = require("mongodb"),
        id = new ObjectId(record.id);
      const stored = await db.collection("certificates").findOne({ _id: id });
      await db
        .collection("certificates")
        .updateOne(
          { _id: id },
          { $set: { png: new Binary(Buffer.from("tampered")) } },
        );
      await assert.rejects(
        () => service.file(record.token, "png"),
        /integrity/,
      );
      await db
        .collection("certificates")
        .updateOne({ _id: id }, { $set: { png: stored.png } });
    });
    await test("Certificate deletion rejects anonymous users, other owners, active records and cross-origin requests", async () => {
      const context = { params: Promise.resolve({ id: record.id }) };
      for (const session of [
        null,
        {
          user: {
            id: owner.id,
            email: "owner@example.com",
            emailVerified: true,
          },
        },
      ]) {
        setSession(session);
        assert(
          [401, 403].includes(
            (
              await revokeRoute.DELETE(
                req({ confirmationId: details.certificateId }),
                context,
              )
            ).status,
          ),
        );
      }
      setSession(admin);
      assert.equal(
        (
          await revokeRoute.DELETE(
            req(
              { confirmationId: details.certificateId },
              "https://attacker.example",
            ),
            context,
          )
        ).status,
        403,
      );
      assert.equal(
        (
          await revokeRoute.DELETE(
            req({ confirmationId: details.certificateId }),
            context,
          )
        ).status,
        409,
      );
      assert(await service.verify(record.token));
    });
    await test("Only the designated admin can revoke; revoked QR stays visible but files stop serving", async () => {
      const context = { params: Promise.resolve({ id: record.id }) };
      setSession({
        user: { id: owner.id, email: "owner@example.com", emailVerified: true },
      });
      assert.equal(
        (await revokeRoute.PATCH(req({ reason: "Test correction" }), context))
          .status,
        403,
      );
      setSession(admin);
      assert.equal(
        (await revokeRoute.PATCH(req({ reason: "Test correction" }), context))
          .status,
        200,
      );
      assert.equal(
        (await revokeRoute.PATCH(req({ reason: "Repeated request" }), context))
          .status,
        200,
      );
      const result = await service.verify(record.token);
      assert.equal(result.status, "revoked");
      assert(!result.revocationReason);
      for (const format of ["png", "pdf"])
        await assert.rejects(
          () => service.file(record.token, format),
          /revoked/,
        );
      assert((await service.file(record.token, "pdf", true)).length > 100);
      const stored = await db
        .collection("certificates")
        .findOne({ token: record.token });
      assert.equal(stored.revokedBy, owner.id);
      assert.equal(stored.revocationReason, "Test correction");
    });
    await test("Deleting a revoked certificate frees its ID, purges revisions and permanently invalidates its old QR", async () => {
      const { ObjectId } = require("mongodb");
      setSession(admin);
      const context = { params: Promise.resolve({ id: record.id }) };
      await db.collection("certificate_artifact_revisions").insertMany([
        {
          certificateRecordId: new ObjectId(record.id),
          testMarker: "delete-test",
        },
        { certificateRecordId: new ObjectId(), testMarker: "delete-test" },
      ]);
      try {
        assert.equal(
          (
            await revokeRoute.DELETE(
              req({ confirmationId: "WRONG-ID" }),
              context,
            )
          ).status,
          400,
        );
        assert(await service.verify(record.token));
        const transaction = from("infrastructure/transaction.ts");
        const originalCollection = transaction.collection;
        try {
          transaction.collection = async (name) =>
            name === "certificate_artifact_revisions"
              ? {
                  deleteMany: async () => {
                    throw new Error("Revision cleanup fixture failure");
                  },
                }
              : originalCollection(name);
          await assert.rejects(
            () => service.deleteRevoked(record.id, details.certificateId),
            /fixture failure/,
          );
        } finally {
          transaction.collection = originalCollection;
        }
        assert.equal((await service.verify(record.token)).status, "revoked");
        assert.equal(
          await db
            .collection("certificate_artifact_revisions")
            .countDocuments({ testMarker: "delete-test" }),
          2,
        );
        assert.equal(
          (
            await revokeRoute.DELETE(
              req({ confirmationId: details.certificateId }),
              context,
            )
          ).status,
          200,
        );
        assert.equal(await service.verify(record.token), null);
        for (const format of ["png", "pdf"])
          await assert.rejects(
            () => service.file(record.token, format, true),
            /unavailable/,
          );
        assert.equal(
          await db
            .collection("certificate_artifact_revisions")
            .countDocuments({ certificateRecordId: new ObjectId(record.id) }),
          0,
        );
        assert.equal(
          await db
            .collection("certificate_artifact_revisions")
            .countDocuments({ testMarker: "delete-test" }),
          1,
        );
        const replacement = await service.issue(owner.id, source, details);
        assert.notEqual(replacement.token, record.token);
        assert.notEqual(replacement.id, record.id);
        assert.equal(
          (await service.verify(replacement.token)).certificateId,
          details.certificateId,
        );
        assert.equal(await service.verify(record.token), null);
        // A stale delete request cannot delete the replacement sharing this ID.
        assert.equal(
          (
            await revokeRoute.DELETE(
              req({ confirmationId: details.certificateId }),
              context,
            )
          ).status,
          404,
        );
        assert.equal(
          (await service.verify(replacement.token)).status,
          "active",
        );
      } finally {
        await db
          .collection("certificate_artifact_revisions")
          .deleteMany({ testMarker: "delete-test" });
      }
    });
  } finally {
    setSession(null);
    await db
      .collection("certificates")
      .deleteMany({ certificateId: details.certificateId });
  }
};
