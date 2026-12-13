# TalentYug certificate registry

The private studio is `/pahchaan/certificates`. Sign in using the existing verified `bharatvicky90@gmail.com` account. Certificate authority is independent of customer workspace roles; no other account can list, upload, download private artifacts, or revoke company records. The allowlist is intentionally fixed to the single address requested by the company.

## Issue

1. Upload a finished PNG/JPEG (up to 3 MB; at most 24 megapixels).
2. Enter the recipient, certificate ID, role, type, period and issue date exactly as printed in the artwork. The system does not perform OCR.
3. Generate a preview. Adjust QR horizontal/vertical position and size until it covers no text, signature or logo. A minimum rendered QR size of 200 pixels is enforced.
4. Confirm issuance. This saves immutable PNG and PDF artifacts in MongoDB, with a 256-bit random verification token, unique certificate ID, file hashes, creation time and issuing account ID.
5. Download both final formats. The preview QR is deliberately not a live certificate; only final issued files contain the live link.

Certificate artwork is rasterized consistently into both formats, so their layouts match. The PDF includes a clickable verification link over the QR. Keep full resolution for printing and check a sample scan after printing.

## Verify and revoke

Anyone possessing `/pahchaan/verify/<token>` can view that particular official record without login. Public endpoints require the complete random token and cannot list records or look them up by sequential certificate ID. The verification page shows the issued details and exact official PNG, plus a PDF download. Compare those details and artwork with the document presented. A QR copied onto altered artwork still leads to the genuine original; it does not automatically authenticate a different paper or image.

Revocation requires a private reason of at least five characters and explicit confirmation in the studio. It is permanent and idempotent. The record retains its original artifacts and records the revoking account, time and reason. The public page shows a revoked warning and stops serving the image/PDF. Internal reasons and administrator identities are never returned publicly. Already downloaded copies cannot be recalled.

## Privacy and deployment

No new environment variables or paid services are required. Existing MongoDB and authentication settings are reused. The canonical HTTPS origin is taken from runtime `NEXTAUTH_URL` first, with `NEXT_PUBLIC_APP_URL` as fallback. Changing the canonical domain later requires preserving old QR links through domain redirects.

Pages and file endpoints return `no-store`, `noindex`, `nofollow` and `no-referrer` directives. Certificates are absent from sitemaps and public menus. These measures discourage indexing; anyone with a link can still share or save a certificate. Unlisted links are not identity-based access control. No analytics or third-party image storage is added.

The repository-root `certificates/` source folder is excluded from Git and Docker build context. Never copy certificates into `public/`. Stored PNG/PDF bytes consume MongoDB storage: inspect actual artifact sizes and back up the certificates collection before database migrations. There is no destructive data retention policy for certificates.

The registry is implemented in the existing Pahchaan backend so the static marketing app remains static. The existing Coolify gateway and Vercel `/pahchaan` routing support the routes without extra proxy configuration. Database indexes are created when the administrator first lists or issues records. Deployment credentials must permit creation of those indexes.

## QR caption rendering

The fixed caption is SVG path artwork. It contains no SVG text nodes and requires no system fonts, font downloads or font configuration in Docker. This prevents missing-glyph boxes in both PNG and PDF exports on slim Linux servers. Previously issued files retain their original bytes until an explicitly authorised, audited rendering correction; old downloaded copies must be replaced with fresh downloads.

## Permanently remove an incorrectly issued certificate

Only the designated administrator can delete a revoked certificate. Choose Delete certificate, type its exact certificate ID and confirm permanent deletion. Active certificates must be revoked first. The record, PNG/PDF and stored artifact revisions are removed in one transaction. Previously downloaded files cannot be recalled, but their old QR stops finding any record. The ID becomes available for a replacement; its newly generated QR is different and must be redistributed. No live certificate is deleted automatically by this feature.
