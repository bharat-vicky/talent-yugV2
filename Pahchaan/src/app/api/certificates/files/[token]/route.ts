import { certificateAdmin } from "@/lib/certificate-access";
import { httpError } from "@/lib/http";
import {
  CertificateService,
  certificateHeaders,
} from "@/application/services/CertificateService";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    await certificateAdmin();
    const format =
      new URL(request.url).searchParams.get("format") === "pdf" ? "pdf" : "png";
    const data = await CertificateService.file(
      (await params).token,
      format,
      true,
    );
    return new Response(new Uint8Array(data), {
      headers: {
        ...certificateHeaders,
        "Content-Type": format === "pdf" ? "application/pdf" : "image/png",
        "Content-Disposition": `attachment; filename="TalentYug-certificate.${format}"`,
      },
    });
  } catch (error) {
    return httpError(error);
  }
}
