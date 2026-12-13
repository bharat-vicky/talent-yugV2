import { z } from "zod";
import { certificateAdmin } from "@/lib/certificate-access";
import {
  checkOrigin,
  readJson,
  rateLimit,
  httpError,
  HttpError,
} from "@/lib/http";
import {
  CertificateService,
  certificateInput,
  certificateHeaders,
} from "@/application/services/CertificateService";

export const runtime = "nodejs";
export async function GET(request: Request) {
  try {
    await certificateAdmin();
    const page = Number(new URL(request.url).searchParams.get("page") || "1");
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
      throw new HttpError("Invalid page", 400);
    return Response.json(await CertificateService.list(page), {
      headers: certificateHeaders,
    });
  } catch (error) {
    return httpError(error);
  }
}
export async function POST(request: Request) {
  try {
    const admin = await certificateAdmin();
    checkOrigin(request);
    await rateLimit(request, "certificate-issue", admin.id, 30);
    const body = z
      .object({
        source: z
          .string()
          .min(1)
          .max(4 * 1024 * 1024)
          .regex(/^[A-Za-z0-9+/]+={0,2}$/),
        details: certificateInput,
        preview: z.boolean().default(false),
      })
      .parse(await readJson(request, 4500000));
    const source = Buffer.from(body.source, "base64");
    if (source.length > 3 * 1024 * 1024)
      throw new HttpError("Use a PNG or JPEG smaller than 3 MB.", 413);
    if (body.preview) {
      const { png } = await CertificateService.preview(source, body.details);
      return new Response(new Uint8Array(png), {
        headers: { ...certificateHeaders, "Content-Type": "image/png" },
      });
    }
    return Response.json(
      await CertificateService.issue(admin.id, source, body.details),
      { status: 201, headers: certificateHeaders },
    );
  } catch (error) {
    return httpError(error);
  }
}
