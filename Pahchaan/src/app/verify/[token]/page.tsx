/* eslint-disable @next/next/no-html-link-for-pages -- The root URL belongs to the separate TalentYug marketing application. */
import type { Metadata } from "next";
import { CertificateService } from "@/application/services/CertificateService";
import { CertificateDownload } from "@/components/certificate-download";
import styles from "../../certificates/certificates.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Certificate verification | TalentYug",
  description: "Compare a certificate with TalentYug’s official record.",
  robots: { index: false, follow: false, noarchive: true },
  referrer: "no-referrer",
  openGraph: {
    title: "TalentYug certificate verification",
    description: "Official certificate verification",
  },
};
const date = (value: unknown) =>
  typeof value === "string"
    ? new Date(`${value}T00:00:00Z`).toLocaleDateString("en-IN", {
        day: "numeric",
        month: "long",
        year: "numeric",
        timeZone: "UTC",
      })
    : "—";
export default async function VerifyCertificate({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  let certificate;
  try {
    certificate = await CertificateService.verify(token);
  } catch {
    return (
      <main className={styles.page}>
        <div className={styles.shell}>
          <a className={styles.brand} href="/">
            TalentYug<span>.</span>
          </a>
          <section className={styles.panel}>
            <p className={styles.eyebrow}>
              VERIFICATION TEMPORARILY UNAVAILABLE
            </p>
            <h1>We couldn’t check this record.</h1>
            <p>
              Please try again shortly. This does not mean the certificate is
              invalid.
            </p>
          </section>
        </div>
      </main>
    );
  }
  const revoked = certificate?.status === "revoked";
  const api = `/pahchaan/api/certificate-verification/${token}`;
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <a className={styles.brand} href="/">
            TalentYug<span>.</span>
          </a>
          <span className={styles.eyebrow}>OFFICIAL CERTIFICATE REGISTRY</span>
        </header>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>A RECORD YOU CAN REFER TO</p>
          <h1>
            {!certificate
              ? "Record not found."
              : revoked
                ? "This certificate has been revoked."
                : "Achievement, on record."}
          </h1>
          <p>
            {!certificate
              ? "This link does not match a TalentYug certificate. Check the QR on your document or contact the issuer."
              : revoked
                ? "TalentYug has withdrawn this certificate. It must no longer be accepted as an active company record."
                : "You’re viewing TalentYug’s official copy. Compare every detail with the certificate presented to you."}
          </p>
        </section>
        {certificate && (
          <>
            <section className={styles.panel} aria-label="Certificate details">
              <div className={styles.row}>
                <span className={revoked ? styles.revoked : styles.active}>
                  {revoked ? "REVOKED" : "ISSUED BY TALENTYUG"}
                </span>
                <span className={styles.muted}>
                  Verified against the company registry
                </span>
              </div>
              <h2>{String(certificate.recipient)}</h2>
              <p>
                {String(certificate.role)} · {String(certificate.kind)}
              </p>
              <dl className={styles.details}>
                <div>
                  <dt>Certificate ID</dt>
                  <dd>{String(certificate.certificateId)}</dd>
                </div>
                <div>
                  <dt>Issued on</dt>
                  <dd>{date(certificate.issuedOn)}</dd>
                </div>
                <div>
                  <dt>Period</dt>
                  <dd>
                    {date(certificate.startsOn)} – {date(certificate.endsOn)}
                  </dd>
                </div>
                <div>
                  <dt>Issuer</dt>
                  <dd>TalentYug Pvt. Ltd.</dd>
                </div>
              </dl>
            </section>
            {!revoked && (
              <section className={styles.panel}>
                <div className={styles.row}>
                  <h2>The official certificate</h2>
                  <CertificateDownload
                    className={styles.button}
                    href={`${api}?format=pdf`}
                    format="pdf"
                  >
                    Download PDF ↗
                  </CertificateDownload>
                </div>
                {/* The protected endpoint checks current revocation status on every read. */}
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <a
                  href={`${api}?format=png`}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <img
                    className={styles.certificate}
                    src={`${api}?format=png`}
                    alt={`Official TalentYug certificate for ${certificate.recipient}`}
                  />
                </a>
                <p className={styles.muted}>
                  Check the recipient, role, dates and certificate ID. A copied
                  QR can still lead to a genuine record; it does not
                  authenticate changes made to another document.
                </p>
              </section>
            )}
          </>
        )}
        <footer className={styles.footer}>
          TalentYug Pvt. Ltd. · Certificate verification
          <br />
          This page is accessible to anyone with its link. Keep it private when
          sharing is not intended.
        </footer>
      </div>
    </main>
  );
}
