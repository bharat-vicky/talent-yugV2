import { httpError, HttpError } from "@/lib/http";
import {
  CertificateService,
  certificateHeaders,
} from "@/application/services/CertificateService";

export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
) {
  try {
    const { token } = await params;
    const format = new URL(request.url).searchParams.get("format");
    if (format === "png" || format === "pdf") {
      const data = await CertificateService.file(token, format);
      return new Response(new Uint8Array(data), {
        headers: {
          ...certificateHeaders,
          "Content-Type": format === "pdf" ? "application/pdf" : "image/png",
          "Content-Disposition": `${format === "pdf" ? "attachment" : "inline"}; filename="TalentYug-certificate.${format}"`,
        },
      });
    }
    const record = await CertificateService.verify(token);
    if (!record) throw new HttpError("Certificate not found", 404);
    return Response.json(record, { headers: certificateHeaders });
  } catch (error) {
    const response = httpError(error);
    for (const [name, value] of Object.entries(certificateHeaders))
      response.headers.set(name, value);
    return response;
  }
}
