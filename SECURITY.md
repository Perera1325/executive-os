# Security
**Controls implemented**
- argon2 password hashing; 12+ character policy; generic login errors; lockout after 5 failures (15 min); rate limits on login/register.
- Opaque server-side sessions (sha256-hashed in DB), httpOnly + SameSite=Lax cookie, `Secure` in production; password change revokes other sessions.
- TOTP MFA; secrets Fernet-encrypted at rest.
- CSRF defence: unsafe `/api/` requests need `X-Requested-With: eos` and an allowed Origin.
- Security headers + CSP; API docs disabled in production; production config refuses weak secrets or insecure cookies.
- Strict input schemas; tenant scoping on every query; RBAC; audit log.
- Document vault: extension allow-list + magic-byte check, size limit, sanitized names, random storage keys, role-restricted, download audit.
- News: only configured feeds, `defusedxml`, sanitized output, http(s) links only.
- No secrets in the repo; `.env` is git-ignored.

**Known limitations / required before real production use**
- Rate limiter is in-memory (use Redis for multiple instances).
- Uploads are on local disk, not encrypted at rest: use encrypted object storage.
- No MFA recovery codes yet; no independent penetration test yet.
- Sinhala/Tamil strings need native-speaker review.

Report vulnerabilities privately to the repository owner; do not open public issues for them.
