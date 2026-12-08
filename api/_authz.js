/**
 * Livreur account-status model (one rule for the whole API).
 *
 *   status        reads (GET)   onboarding / profile   mutations (POST/PUT/DELETE, GPS, uploads)
 *   pending       allowed       allowed                REFUSED  (awaiting admin approval)
 *   active        allowed       allowed                allowed
 *   suspended     refused by getAuth() for every endpoint
 *
 * Every non-GET request of /api/livreur needs an ACTIVE account. GET requests only read
 * the caller's own data (empty for a pending account), so they stay available and a
 * pending Livreur can still open the app, see the "awaiting approval" state and sign out.
 *
 * Kept free of any database import so the rule can be unit-tested.
 */
export const ACTIVE_REQUIRED_MESSAGE = 'Your Livreur account is awaiting admin approval';

/** True when this resource/method combination changes data and therefore needs an active account. */
export function needsActiveAccount(method) {
  return String(method || 'GET').toUpperCase() !== 'GET';
}

export function isActiveProfile(profile) {
  return Boolean(profile) && profile.status === 'active';
}
