import {
  REFRESH_COOKIE,
  decryptToken,
  encryptToken,
  getGoogleCreds,
  parseCookies,
} from '../_lib/authHelpers.js';

export default function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');

  if (req.method !== 'POST') {
    res.status(405).json({ ok: false, error: 'method_not_allowed' });
    return;
  }

  const { clientSecret } = getGoogleCreds();
  if (!clientSecret) {
    res.status(200).json({ ok: false, error: 'missing_server_env' });
    return;
  }

  const cookies = parseCookies(req);
  const headerUtRaw = req.headers['x-user-token'];
  const headerUt = Array.isArray(headerUtRaw) ? headerUtRaw[0] : (headerUtRaw || '').trim();

  const refreshToken =
    decryptToken(cookies[REFRESH_COOKIE], clientSecret) ||
    (headerUt ? decryptToken(headerUt, clientSecret) : null);

  if (!refreshToken) {
    res.status(401).json({ ok: false, error: 'not_authenticated' });
    return;
  }

  // Re-encrypt with a fresh random IV so every user gets their own personal encrypted token
  const userToken = encryptToken(refreshToken, clientSecret);
  res.status(200).json({ ok: true, userToken });
}
