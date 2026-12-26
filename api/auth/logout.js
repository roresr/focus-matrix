import {
  REFRESH_COOKIE,
  SYNC_KEY_COOKIE,
  decryptToken,
  getGoogleCreds,
  getOrigin,
  getServerSyncConfig,
  isHttpsOrigin,
  parseCookies,
  serializeCookie,
} from '../_lib/authHelpers.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const origin = getOrigin(req);
  const secure = isHttpsOrigin(origin);
  const { clientSecret } = getGoogleCreds();
  const { refreshToken: serverRefreshToken } = getServerSyncConfig();

  const cookies = parseCookies(req);
  const refreshToken = clientSecret ? decryptToken(cookies[REFRESH_COOKIE], clientSecret) : null;

  // Never revoke the shared server GOOGLE_REFRESH_TOKEN so other devices (Muse, Chrome, Mac) stay connected
  if (refreshToken && refreshToken !== serverRefreshToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, {
        method: 'POST',
      });
    } catch {
      // Best-effort revoke
    }
  }

  res.setHeader('Set-Cookie', [
    serializeCookie(REFRESH_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
    serializeCookie(SYNC_KEY_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
  ]);
  res.status(200).json({ ok: true });
}
