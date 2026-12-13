/* eslint-disable @next/next/no-html-link-for-pages -- The root URL belongs to the separate TalentYug marketing application. */
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { certificateAdmin } from "@/lib/certificate-access";
import { HttpError } from "@/lib/http";
import CertificateDashboard from "./dashboard";
import styles from "./certificates.module.css";

export const dynamic = "force-dynamic";
export const metadata: Metadata = {
  title: "Certificate studio | TalentYug",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};
export default async function Certificates() {
  let user;
  try {
    user = await certificateAdmin();
  } catch (error) {
    if (error instanceof HttpError && error.status === 401)
      redirect("/pahchaan/login?callbackUrl=%2Fpahchaan%2Fcertificates");
    if (error instanceof HttpError && error.status === 403)
      return (
        <main className={styles.page}>
          <div className={styles.shell}>
            <a href="/" className={styles.brand}>
              TalentYug.
            </a>
            <section className={styles.panel}>
              <h1>Staff access only.</h1>
              <p>
                This area is restricted to TalentYug’s certificate
                administrator.
              </p>
              <a href="/pahchaan/dashboard">Return to your dashboard</a>
            </section>
          </div>
        </main>
      );
    throw error;
  }
  return <CertificateDashboard email={user.email || ""} />;
}
