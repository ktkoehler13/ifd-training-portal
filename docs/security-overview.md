# Security overview

Plain-language summary of where IFD Training Portal data is stored and how it is protected, for review by the department and City IT. Reviewed **November 28, 2026** (updated November 29) against the live database (Supabase project `dnvowshtloojgnerxydx`) and this repository. Statements about a vendor's own infrastructure (encryption, data-center controls) come from that vendor's published documentation and were not independently verified.

## What is stored

| Information | Where |
| --- | --- |
| Personnel list: name, badge, email, role, title, mailing address | Database |
| Training requests, estimated expenses, approvals, comments, history | Database |
| Last 4 digits of SSN (NYS Fire Academy requests only) | Database (`training_requests.academy_ssn_last4`) and the generated Academy registration PDF |
| Saved signatures and signature copies on signed forms | Private file storage |
| Approved request packets, compensation packets, receipts, City Authorization files | Private file storage |
| Sign-in accounts and password hashes | Supabase Auth (passwords are never stored in readable form) |

## Services used

| Service | Role | Location / account |
| --- | --- | --- |
| Supabase | Database, sign-in and file storage | AWS US East (Ohio, `us-east-2`). Organization on the **Free** plan, owned by a personal account. |
| Vercel | Runs the website (ifdtraining.org) | Personal account |
| Resend | Sends workflow notification emails (no SSN digits, signatures or attachments) | Personal account |
| GitHub | Source code (no data or credentials) | Personal account |

## Protections in place

- **Access rules on every table.** All 15 application tables have row-level security: the database itself decides which records a signed-in person can read, so a website bug cannot expose other people's records. Two internal bookkeeping tables have access control on with no client rules, so only the server can read them.
- **Private files.** All 5 storage buckets are private, with size limits. There are no public links. Every download goes through the website's server, which checks the user's access and the file's recorded SHA-256 hash.
- **Sign-in tied to the personnel list.** Only active people on the personnel list can use the portal; deactivating someone blocks them immediately. Permanent passwords need at least 8 characters with an uppercase letter, a lowercase letter and a special character (D26).
- **Privileged work stays on the server.** The database master key is only on the server (Vercel environment settings), never in the browser or in the code repository. Signing, user management and file handling run through server routes that check the person's role and the request's state.
- **Tamper-resistant history.** Signatures, approvals, compensation submissions and City Authorization file records are append-only; database triggers reject edits. Signed PDFs keep fixed copies of each signature.
- **Encryption.** Supabase documents encryption of stored data (AES-256) and of connections (TLS). The website is served only over HTTPS.
- **Database security scan (Nov 28).** Supabase's security advisor was run. Its findings were fixed by `supabase/migrations/20261128120000_database_security_hardening.sql`: signed-out visitors can no longer call any privileged database function, an unused badge/email lookup was closed to all users, and two internal functions were given a fixed search path. Remaining advisor notes are intended: signed-in users call workflow functions that check the caller, role and record state themselves.

- **Signed-out visitors have no table access (Nov 29).** `20261129120000_revoke_anon_table_access.sql` removes all table privileges from the signed-out role, as a second lock behind the access rules.
- **Browser protection headers (Nov 29).** Every page sends a Content-Security-Policy (no framing by other sites, no plugins, no form posts to other sites, scripts only from the portal), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, a strict referrer policy, a permissions policy that turns off camera/microphone/location, and HSTS including subdomains (`next.config.ts`).

## Who can see what

- **Requesters** see their own requests, packets, files and signature.
- **MTO and Deputy Chief** see and act on requests at their review step and have administrative access.
- **Admin and Office** have full administrative access: user management, password resets, all requests and compensation packets (including SSN last-4 on Academy requests), Approved Training, System Settings and request deletion/restoration (D28). Neither can make MTO/DC training decisions.

## Known gaps and recommended actions

These are not yet addressed. Items 1–3 require account-owner action in the vendor dashboards.

1. **Turn on two-step sign-in for the Supabase, Vercel, GitHub and Resend accounts.** Anyone who gets into these accounts can see or change everything. Consider moving them to City-owned accounts.
2. **Upgrade Supabase from Free to Pro.** The Free plan, as currently documented by Supabase, has no downloadable daily backups and may pause an inactive project; Pro adds daily backups and is required for some security settings and vendor compliance documents. Confirm current terms on Supabase's pricing page.
3. **Turn on leaked-password protection** (Supabase → Authentication → password settings). It rejects passwords already exposed in data breaches. Supabase may require a paid plan for it.
4. **No two-step sign-in for portal users.** Sign-in is password-only.
5. **SSN last-4 digits** are protected by access rules but stored as ordinary text and visible to all administrative roles. Decide whether the portal needs to keep them after the Academy form is produced.
6. **No written retention policy** for receipts, signatures, SSN digits and personnel files (also listed as an open decision in DECISIONS.md).
7. **Email and domain records (Porkbun).** DMARC is `p=none` with no report address; a wildcard record sends any made-up subdomain to Porkbun's parking page; there is no CAA record. Supabase public sign-up should be confirmed off (accounts come only from User Management).
8. **Misleading project name.** The live Supabase project is named "ifd-training-portal-dev"; renaming it in the dashboard avoids confusion.

## How to re-check

- Run the Supabase security advisor (Dashboard → Advisors → Security) after database changes.
- `lib/database-security-hardening-db.test.ts` and `lib/anon-table-access-db.test.ts` (part of `npm test`) fail if signed-out visitors regain function or table access; `lib/security-headers.test.ts` checks the headers.
