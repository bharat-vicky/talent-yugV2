/* eslint-disable @next/next/no-html-link-for-pages -- The root URL belongs to the separate TalentYug marketing application. */
"use client";
import { useEffect, useRef, useState } from "react";
import { CertificateDownload } from "@/components/certificate-download";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import styles from "./certificates.module.css";

type RecordItem = {
  id: string;
  token: string;
  recipient: string;
  role: string;
  certificateId: string;
  status: string;
  verificationUrl: string;
  issuedOn: string;
};
type List = {
  items: RecordItem[];
  total: number;
  page: number;
  totalPages: number;
};
const initial = {
  recipient: "",
  certificateId: "",
  role: "",
  kind: "Internship",
  startsOn: "",
  endsOn: "",
  issuedOn: "",
  x: 72,
  y: 73,
  size: 11,
};

export default function CertificateDashboard({ email }: { email: string }) {
  const [details, setDetails] = useState(initial);
  const [source, setSource] = useState("");
  const [fileName, setFileName] = useState("");
  const [preview, setPreview] = useState("");
  const [list, setList] = useState<List>({
    items: [],
    total: 0,
    page: 1,
    totalPages: 1,
  });
  const [page, setPage] = useState(1),
    [refresh, setRefresh] = useState(0);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [issued, setIssued] = useState<RecordItem | null>(null);
  const [revoking, setRevoking] = useState<RecordItem | null>(null),
    [reason, setReason] = useState("");
  const [deleting, setDeleting] = useState<RecordItem | null>(null);
  const [deleteConfirmation, setDeleteConfirmation] = useState("");
  const [deleteError, setDeleteError] = useState("");
  const previewUrl = useRef("");
  const fileRef = useRef<HTMLInputElement>(null);
  useEffect(
    () => () => {
      if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    },
    [],
  );
  useEffect(() => {
    const controller = new AbortController();
    fetch(`/pahchaan/api/certificates?page=${page}`, {
      signal: controller.signal,
      cache: "no-store",
    })
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok)
          throw new Error(data.error || "Could not load certificates");
        if (!controller.signal.aborted) setList(data);
      })
      .catch((err) => {
        if (!controller.signal.aborted) setError(err.message);
      });
    return () => controller.abort();
  }, [page, refresh]);
  function invalidatePreview() {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
    previewUrl.current = "";
    setPreview("");
    setIssued(null);
  }
  async function chooseFile(file?: File) {
    invalidatePreview();
    setSource("");
    setFileName("");
    setError("");
    if (!file) return;
    if (
      !["image/png", "image/jpeg"].includes(file.type) ||
      file.size > 3 * 1024 * 1024
    ) {
      setError("Choose a PNG or JPEG smaller than 3 MB.");
      return;
    }
    setBusy(true);
    try {
      const result = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result).split(",")[1]);
        reader.onerror = () => reject(new Error("Could not read this image"));
        reader.readAsDataURL(file);
      });
      setSource(result);
      setFileName(file.name);
    } catch {
      setError("Could not read this image. Please choose it again.");
    } finally {
      setBusy(false);
    }
  }
  async function generate(isPreview: boolean) {
    setBusy(true);
    setMessage("");
    setError("");
    try {
      if (!source) throw new Error("Choose a certificate image first.");
      const response = await fetch("/pahchaan/api/certificates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ source, details, preview: isPreview }),
      });
      if (!response.ok) {
        const data = await response.json();
        throw new Error(
          data.error === "Invalid input"
            ? "Check every field, date and certificate ID. Use letters, numbers, /, -, _ or . in the ID."
            : data.error || "Could not generate certificate",
        );
      }
      if (isPreview) {
        if (previewUrl.current) URL.revokeObjectURL(previewUrl.current);
        previewUrl.current = URL.createObjectURL(await response.blob());
        setPreview(previewUrl.current);
        setMessage(
          "Preview ready. Check the QR does not cover any text or signature before issuing.",
        );
      } else {
        const record = await response.json();
        setIssued(record);
        setPage(1);
        setRefresh((value) => value + 1);
        setMessage(
          "Certificate issued. Download the PNG and PDF below. Its record is now permanent.",
        );
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not complete this action.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function revoke() {
    if (!revoking) return;
    setBusy(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(
        `/pahchaan/api/certificates/${revoking.id}`,
        {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ reason }),
        },
      );
      if (!response.ok)
        throw new Error(
          (await response.json()).error || "Could not revoke certificate",
        );
      setMessage(
        `Certificate ${revoking.certificateId} has been revoked. Its QR now shows the revoked status.`,
      );
      setRevoking(null);
      setReason("");
      setIssued(null);
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Could not revoke certificate.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function deleteCertificate() {
    if (!deleting || deleteConfirmation.trim() !== deleting.certificateId)
      return;
    setBusy(true);
    setDeleteError("");
    try {
      const response = await fetch(
        `/pahchaan/api/certificates/${deleting.id}`,
        {
          method: "DELETE",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ confirmationId: deleteConfirmation.trim() }),
        },
      );
      if (!response.ok)
        throw new Error(
          (await response.json()).error || "Could not delete certificate",
        );
      setMessage(
        `Certificate ${deleting.certificateId} was permanently deleted. You can now issue the corrected certificate with this ID; download and share its new QR.`,
      );
      setDeleting(null);
      setDeleteConfirmation("");
      setIssued(null);
      setError("");
      setPage(1);
      setRefresh((value) => value + 1);
    } catch (failure) {
      setDeleteError(
        failure instanceof Error
          ? failure.message
          : "Could not delete certificate. Try again.",
      );
    } finally {
      setBusy(false);
    }
  }
  const downloads = (record: RecordItem) => (
    <div className={styles.actions}>
      <CertificateDownload
        className={styles.button}
        href={`/pahchaan/api/certificates/files/${record.token}?format=png`}
        format="png"
      >
        Download PNG
      </CertificateDownload>
      <CertificateDownload
        className={styles.button}
        href={`/pahchaan/api/certificates/files/${record.token}?format=pdf`}
        format="pdf"
      >
        Download PDF
      </CertificateDownload>
      <a
        className={styles.textLink}
        href={record.verificationUrl}
        target="_blank"
        rel="noopener noreferrer"
      >
        Verify ↗
      </a>
    </div>
  );
  return (
    <main className={styles.page}>
      <div className={styles.shell}>
        <header className={styles.header}>
          <a className={styles.brand} href="/">
            TalentYug<span>.</span>
          </a>
          <div className={styles.staff}>
            PRIVATE CERTIFICATE STUDIO<span>{email}</span>
          </div>
        </header>
        <section className={styles.hero}>
          <p className={styles.eyebrow}>TRUST, WITH A TRACEABLE RECORD</p>
          <h1>
            Recognise the work.
            <br />
            <em>Stand behind it.</em>
          </h1>
          <p>
            Issue an official certificate with its own verification QR. Keep
            every achievement on record, and every correction accountable.
          </p>
        </section>
        {error && (
          <div role="alert" className={styles.error}>
            {error}
          </div>
        )}
        {message && (
          <div role="status" className={styles.notice}>
            {message}
          </div>
        )}
        <div className={styles.grid}>
          <form
            className={styles.panel}
            onSubmit={(event) => {
              event.preventDefault();
              void generate(true);
            }}
          >
            <p className={styles.eyebrow}>01 / PREPARE THE RECORD</p>
            <h2>Issue a certificate</h2>
            <fieldset disabled={busy || !!issued} className={styles.fieldset}>
              <label className={styles.upload}>
                Certificate image
                <span>PNG or JPEG · up to 3 MB · landscape recommended</span>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/jpeg"
                  onChange={(event) => void chooseFile(event.target.files?.[0])}
                  required
                />
                {fileName && <strong>{fileName}</strong>}
              </label>
              <div className={styles.formGrid}>
                <label>
                  Recipient’s full name
                  <input
                    value={details.recipient}
                    required
                    maxLength={160}
                    onChange={(e) => {
                      invalidatePreview();
                      setDetails({ ...details, recipient: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Certificate ID
                  <input
                    value={details.certificateId}
                    required
                    maxLength={100}
                    placeholder="TY/INT/2026/31"
                    onChange={(e) => {
                      invalidatePreview();
                      setDetails({ ...details, certificateId: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Role / programme
                  <input
                    value={details.role}
                    required
                    maxLength={160}
                    placeholder="Web Developer Intern"
                    onChange={(e) => {
                      invalidatePreview();
                      setDetails({ ...details, role: e.target.value });
                    }}
                  />
                </label>
                <label>
                  Certificate type
                  <select
                    value={details.kind}
                    onChange={(e) => {
                      invalidatePreview();
                      setDetails({ ...details, kind: e.target.value });
                    }}
                  >
                    {["Internship", "Employment", "Training"].map((kind) => (
                      <option key={kind}>{kind}</option>
                    ))}
                  </select>
                </label>
                {(
                  [
                    ["startsOn", "Start date"],
                    ["endsOn", "End date"],
                    ["issuedOn", "Issue date"],
                  ] as const
                ).map(([key, label]) => (
                  <label key={key}>
                    {label}
                    <input
                      type="date"
                      required
                      value={details[key]}
                      onChange={(e) => {
                        invalidatePreview();
                        setDetails({ ...details, [key]: e.target.value });
                      }}
                    />
                  </label>
                ))}
              </div>
              <details className={styles.placement}>
                <summary>Adjust QR position</summary>
                <p className={styles.muted}>
                  Preview the placement before issuing. Position is measured
                  from the top-left corner.
                </p>
                {(
                  [
                    ["x", "Horizontal position", 0, 90],
                    ["y", "Vertical position", 0, 90],
                    ["size", "QR size", 8, 24],
                  ] as const
                ).map(([key, label, min, max]) => (
                  <label key={key}>
                    {label} · {details[key]}%
                    <input
                      type="range"
                      min={min}
                      max={max}
                      value={details[key]}
                      onChange={(e) => {
                        invalidatePreview();
                        setDetails({
                          ...details,
                          [key]: Number(e.target.value),
                        });
                      }}
                    />
                  </label>
                ))}
              </details>
              <button
                className={styles.button}
                type="submit"
                disabled={!source}
              >
                Generate preview
              </button>
            </fieldset>
          </form>
          <section className={styles.panel}>
            <p className={styles.eyebrow}>02 / CHECK, THEN ISSUE</p>
            <h2>Make it official</h2>
            {issued ? (
              <>
                <span className={styles.active}>ISSUED SUCCESSFULLY</span>
                <h3>{issued.recipient}</h3>
                <p>{issued.certificateId}</p>
                {downloads(issued)}
                <p className={styles.muted}>
                  The QR in these files opens this exact company record. Keep
                  your originals safely backed up.
                </p>
                <button
                  className={styles.button}
                  onClick={() => {
                    invalidatePreview();
                    setDetails(initial);
                    setSource("");
                    setFileName("");
                    if (fileRef.current) fileRef.current.value = "";
                  }}
                >
                  Prepare another certificate
                </button>
              </>
            ) : preview ? (
              <>
                <span className={styles.previewLabel}>
                  PREVIEW ONLY · NOT ISSUED
                </span>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={preview}
                  alt="Certificate preview showing QR placement"
                  className={styles.certificate}
                />
                <p className={styles.muted}>
                  Confirm the name, dates and ID match the artwork. The system
                  does not extract or correct text inside your image. The
                  preview QR is a placeholder; the final QR is generated when
                  you issue.
                </p>
                <button
                  className={styles.primary}
                  disabled={busy}
                  onClick={() => void generate(false)}
                >
                  {busy ? "Issuing…" : "Confirm & issue certificate"}
                </button>
              </>
            ) : (
              <div className={styles.empty}>
                <span>↗</span>
                <h3>A lasting record starts here.</h3>
                <p>
                  Upload your finished artwork, enter matching details, and
                  generate a preview to check the QR placement.
                </p>
              </div>
            )}
            <p className={styles.muted}>
              No public directory. Anyone with a QR link can view and share that
              specific record.
            </p>
          </section>
        </div>
        <section className={styles.panel}>
          <div className={styles.row}>
            <div>
              <p className={styles.eyebrow}>THE COMPANY RECORD</p>
              <h2>
                Issued certificates{" "}
                <span className={styles.muted}>({list.total})</span>
              </h2>
            </div>
            <button
              className={styles.button}
              disabled={busy}
              onClick={() => {
                setError("");
                setRefresh((value) => value + 1);
              }}
            >
              Refresh records
            </button>
          </div>
          {!list.items.length ? (
            <p className={styles.muted}>No certificates issued yet.</p>
          ) : (
            <div className={styles.records}>
              {list.items.map((record) => (
                <article key={record.id} className={styles.record}>
                  <div>
                    <span
                      className={
                        record.status === "revoked"
                          ? styles.revoked
                          : styles.active
                      }
                    >
                      {record.status === "revoked" ? "REVOKED" : "ACTIVE"}
                    </span>
                    <h3>{record.recipient}</h3>
                    <p>
                      {record.role} · {record.certificateId}
                    </p>
                  </div>
                  <div>
                    {downloads(record)}
                    {record.status === "active" && (
                      <button
                        className={styles.danger}
                        disabled={busy}
                        onClick={() => {
                          setRevoking(record);
                          setReason("");
                        }}
                      >
                        Revoke certificate
                      </button>
                    )}
                    {record.status === "revoked" && (
                      <button
                        className={styles.danger}
                        disabled={busy}
                        onClick={() => {
                          setDeleting(record);
                          setDeleteConfirmation("");
                          setDeleteError("");
                        }}
                      >
                        Delete certificate
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
          <div className={styles.row}>
            <p className={styles.muted}>
              Page {page} of {Math.max(1, list.totalPages)}
            </p>
            <div className={styles.actions}>
              <button
                className={styles.button}
                disabled={page <= 1 || busy}
                onClick={() => setPage(page - 1)}
              >
                Previous
              </button>
              <button
                className={styles.button}
                disabled={page >= list.totalPages || busy}
                onClick={() => setPage(page + 1)}
              >
                Next
              </button>
            </div>
          </div>
        </section>
        {revoking && (
          <section
            className={styles.revokeBox}
            aria-label="Confirm certificate revocation"
          >
            <h2>Revoke {revoking.certificateId}?</h2>
            <p>
              This permanently marks {revoking.recipient}’s record as revoked.
              The QR will show a warning. Previously downloaded copies cannot be
              recalled.
            </p>
            <label>
              Internal reason (not shown publicly)
              <textarea
                minLength={5}
                maxLength={500}
                value={reason}
                onChange={(e) => setReason(e.target.value)}
              />
            </label>
            <div className={styles.actions}>
              <button
                className={styles.danger}
                disabled={busy || reason.trim().length < 5}
                onClick={() => void revoke()}
              >
                Confirm revocation
              </button>
              <button
                className={styles.button}
                disabled={busy}
                onClick={() => setRevoking(null)}
              >
                Cancel
              </button>
            </div>
          </section>
        )}
        <Dialog
          open={!!deleting}
          onOpenChange={(open) => {
            if (!open && !busy) setDeleting(null);
          }}
        >
          <DialogContent showCloseButton={!busy}>
            <DialogTitle>Permanently delete certificate?</DialogTitle>
            <DialogDescription>
              Delete {deleting?.recipient}’s revoked certificate (
              {deleting?.certificateId}), its PNG/PDF files and saved artifact
              revisions. This cannot be undone. The old QR will no longer
              verify. You can reuse the certificate ID, but the replacement will
              receive a new QR link.
            </DialogDescription>
            <label
              htmlFor="delete-certificate-confirmation"
              className="text-sm"
            >
              Type {deleting?.certificateId} to confirm
            </label>
            <input
              id="delete-certificate-confirmation"
              className="rounded-md border px-3 py-2"
              value={deleteConfirmation}
              disabled={busy}
              autoComplete="off"
              onChange={(event) => setDeleteConfirmation(event.target.value)}
            />
            {deleteError && (
              <p role="alert" className="text-sm text-red-700">
                {deleteError}
              </p>
            )}
            <div className="flex flex-wrap gap-3">
              <button
                className={styles.danger}
                disabled={
                  busy || deleteConfirmation.trim() !== deleting?.certificateId
                }
                onClick={() => void deleteCertificate()}
              >
                {busy ? "Deleting…" : "Permanently delete"}
              </button>
              <button
                className={styles.button}
                disabled={busy}
                onClick={() => setDeleting(null)}
              >
                Cancel
              </button>
            </div>
          </DialogContent>
        </Dialog>
        <footer className={styles.footer}>
          TalentYug Pvt. Ltd. · Private certificate studio
          <br />
          Only the designated company administrator can issue, revoke or delete
          records.
        </footer>
      </div>
    </main>
  );
}
