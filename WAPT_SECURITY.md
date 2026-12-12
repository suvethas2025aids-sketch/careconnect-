# WAPT and Security Verification — CareConnect

## Authentication & Session Controls

- Passwords hashed with `bcryptjs` using 12 salt rounds (minimum 10 enforced).
- Dual JWT access + refresh tokens issued in `HttpOnly`, `SameSite` cookies (`Secure` in production).
- Refresh tokens stored as SHA-256 hashes in MongoDB; logout and password resets increment `tokenVersion` to immediately revoke active tokens.
- Idle session timeout (`SESSION_TIMEOUT_MINUTES`, default 60) enforced in authentication middleware.
- Login, registration, and password reset endpoints protected by dedicated `express-rate-limit` policies.

## Authorization & SOC 2-Aligned RBAC

- Six roles enforced exclusively in Express middleware (`allowRoles`): `admin`, `doctor`, `patient`, `receptionist`, `pharmacist`, `lab_staff`.
- Doctors require administrator approval (`approved: true`) before accessing clinical or schedule endpoints.
- Medical records, prescriptions, lab reports, consultations, and invoices enforce participant/ownership scoping.
- Security-relevant events are recorded in the `AuditLog` collection. (Note: controls align with SOC 2-style RBAC practices; this does not constitute formal SOC 2 certification.)

## OWASP Top 10 Hardening

- Helmet security headers (`X-Content-Type-Options`, HSTS in production, `x-powered-by` disabled).
- Recursive request sanitization (`backend/middleware/sanitize.js`) stripping `$` operators, dotted keys, prototype-pollution keys, and script payloads.
- Zod schema validation (`backend/middleware/validate.js`) on request payloads, including `.strict()` rejection of raw card numbers/CVVs in billing checkout.
- File uploads (EMR documents and lab reports) capped at 5 MB, restricted to PDF/JPEG/PNG, verified by magic-byte signatures, and stored under random UUID filenames.
- Stack traces and internal server details masked in production responses.
- Strict CORS origin allowlist with `credentials: true` and explicit HTTP method restrictions.

## AI & Vector Search Safety

- AI keys (`GEMINI_API_KEY`, `AI_API_KEY`, `PINECONE_API_KEY`) remain strictly on the Express backend.
- AI endpoint is restricted to authenticated patients and rate-limited (`aiLimiter`).
- Prompt-injection patterns and cross-patient retrieval queries are blocked and logged.
- Pinecone queries enforce tenant-specific `namespace: patient_<id>` and metadata filter `{ patientId }`.
- System instructions strictly prohibit medical diagnosis or independent prescribing.
