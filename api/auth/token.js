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
  const { clientId, clientSecret } = getGoogleCreds();

  if (!clientId || !clientSecret) {
    res.status(200).json({ connected: false, missingEnv: true });
    return;
  }

  const cookies = parseCookies(req);
  const refreshToken = decryptToken(cookies[REFRESH_COOKIE], clientSecret);
  if (!refreshToken) {
    res.status(200).json({ connected: false });
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: clientSecret,
        refresh_token: refreshToken,
        grant_type: 'refresh_token',
      }).toString(),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || !tokenJson.access_token) {
      if (tokenRes.status === 400 || tokenRes.status === 401) {
        res.setHeader(
          'Set-Cookie',
          serializeCookie(REFRESH_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
        );
        res.status(200).json({ connected: false, expired: true });
        return;
      }
      res.status(502).json({ connected: false, error: 'refresh_failed' });
      return;
    }

    res.status(200).json({
      connected: true,
      access_token: tokenJson.access_token,
      expires_in: tokenJson.expires_in || 3600,
    });
  } catch {
    res.status(502).json({ connected: false, error: 'network_error' });
  }
}
