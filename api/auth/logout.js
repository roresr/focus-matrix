import {
  REFRESH_COOKIE,
  decryptToken,
  getGoogleCreds,
  getOrigin,
  isHttpsOrigin,
  parseCookies,
  serializeCookie,
} from '../_lib/authHelpers.js';

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  const origin = getOrigin(req);
  const secure = isHttpsOrigin(origin);
  const { clientSecret } = getGoogleCreds();

  const cookies = parseCookies(req);
  const refreshToken = clientSecret ? decryptToken(cookies[REFRESH_COOKIE], clientSecret) : null;

  if (refreshToken) {
    try {
      await fetch(`https://oauth2.googleapis.com/revoke?token=${encodeURIComponent(refreshToken)}`, {
        method: 'POST',
      });
    } catch {
      // Best-effort revoke
    }
  }

  res.setHeader(
    'Set-Cookie',
    serializeCookie(REFRESH_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
  );
  res.status(200).json({ ok: true });
}
