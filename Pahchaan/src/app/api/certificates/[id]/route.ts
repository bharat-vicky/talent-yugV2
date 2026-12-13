import { z } from "zod";
import { certificateAdmin } from "@/lib/certificate-access";
import { checkOrigin, readJson, httpError } from "@/lib/http";
import {
  CertificateService,
  certificateHeaders,
} from "@/application/services/CertificateService";

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const admin = await certificateAdmin();
    checkOrigin(request);
    const body = z
      .object({ reason: z.string().trim().min(5).max(500) })
      .parse(await readJson(request, 4096));
    await CertificateService.revoke((await params).id, admin.id, body.reason);
    return Response.json(
      { status: "revoked" },
      { headers: certificateHeaders },
    );
  } catch (error) {
    return httpError(error);
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    await certificateAdmin();
    checkOrigin(request);
    const body = z
      .object({ confirmationId: z.string().trim().min(2).max(100) })
      .parse(await readJson(request, 4096));
    await CertificateService.deleteRevoked(
      (await params).id,
      body.confirmationId,
    );
    return Response.json(
      { status: "deleted" },
      { headers: certificateHeaders },
    );
  } catch (error) {
    return httpError(error);
  }
}
