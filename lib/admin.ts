/**
 * Centralised admin-email check.
 *
 * Admins are identified by explicit email address only.
 *
 * Override with NEXT_PUBLIC_ADMIN_EMAIL for a single explicit address,
 * or add known admin accounts to ADMIN_ADDRESSES.
 */

const ADMIN_EMAIL_ENV = process.env.NEXT_PUBLIC_ADMIN_EMAIL

// Explicit individual admin addresses (all lower-case).
const ADMIN_ADDRESSES = [
  'simon@teamtwobees.com',
  'simon@threelanes.app',
  'admin@threelanes.app',
]

export function isAdminEmail(email: string | null | undefined): boolean {
  if (!email) return false
  const lower = email.toLowerCase()

  // Explicit env var takes highest priority.
  if (ADMIN_EMAIL_ENV && lower === ADMIN_EMAIL_ENV.toLowerCase()) return true

  // Explicit addresses.
  return ADMIN_ADDRESSES.includes(lower)
}
