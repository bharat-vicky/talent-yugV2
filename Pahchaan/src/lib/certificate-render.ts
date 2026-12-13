import sharp from "sharp";
import QRCode from "qrcode";
import { jsPDF } from "jspdf";
import { HttpError } from "@/lib/http";

export type QrPlacement = { x: number; y: number; size: number };

export async function renderCertificate(
  source: Buffer,
  url: string,
  position: QrPlacement,
) {
  let image: Buffer, width: number, height: number;
  try {
    const input = sharp(source, {
      limitInputPixels: 24000000,
      animated: false,
    });
    const meta = await input.metadata();
    if (!["png", "jpeg"].includes(meta.format || "") || (meta.pages || 1) > 1)
      throw new Error("Unsupported format");
    const normalized = await input
      .rotate()
      .flatten({ background: "#ffffff" })
      .png()
      .toBuffer({ resolveWithObject: true });
    image = normalized.data;
    width = normalized.info.width;
    height = normalized.info.height;
    if (width < 800 || height < 600 || width > 7000 || height > 7000)
      throw new Error("Image size");
  } catch {
    throw new HttpError(
      "Upload a valid PNG or JPEG certificate, at least 800 × 600 pixels and at most 24 megapixels.",
      400,
    );
  }
  const side = Math.round((Math.min(width, height) * position.size) / 100);
  if (side < 200)
    throw new HttpError(
      "The QR would be too small to scan reliably. Increase its size or upload a higher-resolution image.",
      400,
    );
  const caption = Math.max(26, Math.round(side * 0.15));
  const left = Math.round((width * position.x) / 100),
    top = Math.round((height * position.y) / 100);
  if (
    left < 0 ||
    top < 0 ||
    left + side > width ||
    top + side + caption > height
  )
    throw new HttpError(
      "The QR placement extends beyond the certificate. Move it up or left.",
      400,
    );
  const qr = await QRCode.toBuffer(url, {
    type: "png",
    width: side,
    margin: 4,
    errorCorrectionLevel: "M",
    color: { dark: "#163f58", light: "#ffffff" },
  });
  const label = Buffer.from(
    `<svg width="${side}" height="${caption}"><rect width="100%" height="100%" fill="white"/><text x="50%" y="60%" text-anchor="middle" font-family="sans-serif" font-size="${Math.round(caption * 0.45)}" fill="#163f58">SCAN TO VERIFY · TALENTYUG</text></svg>`,
  );
  const png = await sharp(image)
    .composite([
      { input: qr, left, top },
      { input: label, left, top: top + side },
    ])
    .png()
    .toBuffer();
  const pdf = new jsPDF({
    orientation: width >= height ? "landscape" : "portrait",
    unit: "pt",
    format: [(width * 72) / 300, (height * 72) / 300],
    compress: true,
  });
  const pageWidth = pdf.internal.pageSize.getWidth(),
    pageHeight = pdf.internal.pageSize.getHeight();
  pdf.addImage(
    png.toString("base64"),
    "PNG",
    0,
    0,
    pageWidth,
    pageHeight,
    undefined,
    "FAST",
  );
  pdf.link(
    (left / width) * pageWidth,
    (top / height) * pageHeight,
    (side / width) * pageWidth,
    ((side + caption) / height) * pageHeight,
    { url },
  );
  pdf.setProperties({
    title: "TalentYug certificate",
    creator: "TalentYug certificate registry",
  });
  return { png, pdf: Buffer.from(pdf.output("arraybuffer")), width, height };
}
