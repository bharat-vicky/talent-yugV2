import crypto from "node:crypto";
import { Binary, ObjectId } from "mongodb";
import { z } from "zod";
import { collection, withTransaction } from "@/infrastructure/transaction";
import { HttpError } from "@/lib/http";
import { renderCertificate } from "@/lib/certificate-render";

const day = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine(
    (value) =>
      !Number.isNaN(Date.parse(value)) &&
      new Date(value).toISOString().slice(0, 10) === value,
    "Enter a real date",
  );
export const certificateInput = z
  .object({
    recipient: z.string().trim().min(2).max(160),
    certificateId: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .regex(/^[a-zA-Z0-9/_.-]+$/),
    role: z.string().trim().min(2).max(160),
    kind: z.enum(["Internship", "Employment", "Training"]),
    startsOn: day,
    endsOn: day,
    issuedOn: day,
    x: z.number().min(0).max(95),
    y: z.number().min(0).max(95),
    size: z.number().min(8).max(24),
  })
  .refine((value) => value.startsOn <= value.endsOn, {
    message: "End date must follow the start date",
    path: ["endsOn"],
  });
export type CertificateInput = z.infer<typeof certificateInput>;
export const certificateHeaders = {
  "Cache-Control": "private, no-store, max-age=0",
  "X-Robots-Tag": "noindex, nofollow, noarchive, nosnippet",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
};

function digest(value: Buffer) {
  return crypto.createHash("sha256").update(value).digest("hex");
}
function bytes(value: Binary | Buffer) {
  return value instanceof Binary
    ? Buffer.from(value.buffer)
    : Buffer.from(value);
}
function publicData(record: Record<string, unknown>) {
  return Object.fromEntries(
    [
      "recipient",
      "certificateId",
      "role",
      "kind",
      "startsOn",
      "endsOn",
      "issuedOn",
      "status",
      "createdAt",
      "revokedAt",
      "pngHash",
      "pdfHash",
    ].map((key) => [key, record[key]]),
  );
}
let indexPromise: Promise<unknown> | undefined;
async function records() {
  const certificates = await collection("certificates");
  indexPromise ??= Promise.all([
    certificates.createIndex({ token: 1 }, { unique: true }),
    certificates.createIndex({ certificateId: 1 }, { unique: true }),
    certificates.createIndex({ createdAt: -1, _id: -1 }),
  ]).catch((error) => {
    indexPromise = undefined;
    throw error;
  });
  await indexPromise;
  return certificates;
}
export class CertificateService {
  static verificationUrl(token: string) {
    // NEXTAUTH_URL is read at runtime; NEXT_PUBLIC values can be baked into a
    // build and must not override the active deployment's canonical origin.
    const configured =
      process.env.NEXTAUTH_URL || process.env.NEXT_PUBLIC_APP_URL;
    if (!configured)
      throw new HttpError(
        "Configure the public site URL before issuing certificates.",
        503,
      );
    const url = new URL(configured);
    if (
      url.protocol !== "https:" &&
      !["localhost", "127.0.0.1"].includes(url.hostname)
    )
      throw new HttpError("Certificate links require HTTPS.", 503);
    return `${url.origin}/pahchaan/verify/${token}`;
  }
  static async preview(source: Buffer, input: CertificateInput) {
    return renderCertificate(
      source,
      this.verificationUrl("preview-not-issued"),
      input,
    );
  }
  static async issue(actorId: string, source: Buffer, input: CertificateInput) {
    const data = certificateInput.parse(input),
      token = crypto.randomBytes(32).toString("hex");
    const artifacts = await renderCertificate(
      source,
      this.verificationUrl(token),
      data,
    );
    if (artifacts.png.length + artifacts.pdf.length > 12 * 1024 * 1024)
      throw new HttpError(
        "Certificate is too large to store. Use a smaller image.",
        413,
      );
    const record = {
      ...data,
      token,
      status: "active",
      captionRenderer: "outline-v1",
      createdAt: new Date(),
      createdBy: actorId,
      sourceHash: digest(source),
      pngHash: digest(artifacts.png),
      pdfHash: digest(artifacts.pdf),
      png: new Binary(artifacts.png),
      pdf: new Binary(artifacts.pdf),
      width: artifacts.width,
      height: artifacts.height,
    };
    try {
      const result = await (await records()).insertOne(record);
      return {
        ...publicData(record),
        id: result.insertedId.toString(),
        verificationUrl: this.verificationUrl(token),
        token,
      };
    } catch (error) {
      if ((error as { code?: number }).code === 11000)
        throw new HttpError(
          "This certificate ID already exists. To correct it, revoke and permanently delete the old record, then issue again with the same ID. The replacement will have a new QR link.",
          409,
        );
      throw error;
    }
  }
  static async list(page: number) {
    const certificates = await records();
    const [rows, total] = await Promise.all([
      certificates
        .find({}, { projection: { png: 0, pdf: 0, sourceHash: 0 } })
        .sort({ createdAt: -1, _id: -1 })
        .skip((page - 1) * 20)
        .limit(20)
        .toArray(),
      certificates.countDocuments(),
    ]);
    return {
      items: rows.map((row) => ({
        ...publicData(row),
        id: row._id.toString(),
        token: row.token,
        verificationUrl: this.verificationUrl(row.token),
      })),
      total,
      page,
      totalPages: Math.ceil(total / 20),
    };
  }
  static async verify(token: string) {
    if (!/^[a-f0-9]{64}$/.test(token)) return null;
    const record = await (
      await collection("certificates")
    ).findOne({ token }, { projection: { png: 0, pdf: 0 } });
    return record ? publicData(record) : null;
  }
  static async file(token: string, format: "png" | "pdf", admin = false) {
    if (!/^[a-f0-9]{64}$/.test(token))
      throw new HttpError("Certificate not found", 404);
    const record = await (
      await collection("certificates")
    ).findOne(
      { token, ...(admin ? {} : { status: "active" }) },
      { projection: { [format]: 1, [`${format}Hash`]: 1 } },
    );
    if (!record) throw new HttpError("Certificate unavailable or revoked", 404);
    const data = bytes(record[format]);
    if (digest(data) !== record[`${format}Hash`])
      throw new HttpError(
        "Certificate integrity check failed. Contact TalentYug.",
        503,
      );
    return data;
  }
  static async revoke(id: string, actorId: string, reason: string) {
    if (!ObjectId.isValid(id))
      throw new HttpError("Certificate not found", 404);
    const certificates = await collection("certificates");
    const record = await certificates.findOneAndUpdate(
      { _id: new ObjectId(id), status: "active" },
      {
        $set: {
          status: "revoked",
          revokedAt: new Date(),
          revokedBy: actorId,
          revocationReason: reason,
        },
      },
      { returnDocument: "after", projection: { png: 0, pdf: 0 } },
    );
    if (!record && !(await certificates.findOne({ _id: new ObjectId(id) })))
      throw new HttpError("Certificate not found", 404);
  }

  static async deleteRevoked(id: string, confirmationId: string) {
    if (!ObjectId.isValid(id))
      throw new HttpError("Certificate not found", 404);
    await withTransaction(async () => {
      const certificates = await collection("certificates");
      const record = await certificates.findOne(
        { _id: new ObjectId(id) },
        { projection: { certificateId: 1, status: 1 } },
      );
      if (!record) throw new HttpError("Certificate not found", 404);
      if (record.status !== "revoked")
        throw new HttpError("Revoke this certificate before deleting it.", 409);
      if (confirmationId !== record.certificateId)
        throw new HttpError(
          "Type the exact certificate ID to confirm deletion.",
          400,
        );
      const deleted = await certificates.deleteOne({
        _id: record._id,
        status: "revoked",
        certificateId: confirmationId,
      });
      if (deleted.deletedCount !== 1)
        throw new HttpError("Certificate changed. Refresh and try again.", 409);
      // Remove preserved artifact revisions too; deleting only the main row
      // would leave the candidate's certificate files in the database.
      await (
        await collection("certificate_artifact_revisions")
      ).deleteMany({ certificateRecordId: record._id });
    });
  }
}
