import {
  REFRESH_COOKIE,
  STATE_COOKIE,
  decryptToken,
  encryptToken,
  getGoogleCreds,
  getOrigin,
  isHttpsOrigin,
  parseCookies,
  serializeCookie,
} from '../_lib/authHelpers.js';

export default async function handler(req, res) {
  const origin = getOrigin(req);
  const secure = isHttpsOrigin(origin);
  const { clientId, clientSecret } = getGoogleCreds();

  if (!clientId || !clientSecret) {
    res.redirect(302, '/?auth_error=missing_server_env');
    return;
  }

  const query = req.query || {};
  if (query.error) {
    res.redirect(302, `/?auth_error=${encodeURIComponent(String(query.error))}`);
    return;
  }

  const code = typeof query.code === 'string' ? query.code : '';
  const state = typeof query.state === 'string' ? query.state : '';
  const cookies = parseCookies(req);

  if (!code || !state || cookies[STATE_COOKIE] !== state) {
    res.setHeader(
      'Set-Cookie',
      serializeCookie(STATE_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
    );
    res.redirect(302, '/?auth_error=invalid_state');
    return;
  }

  try {
    const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: clientId,
        client_secret: clientSecret,
        redirect_uri: `${origin}/api/auth/callback`,
        grant_type: 'authorization_code',
      }).toString(),
    });

    const tokenJson = await tokenRes.json();
    if (!tokenRes.ok || tokenJson.error) {
      const errCode = tokenJson.error || 'token_exchange_failed';
      res.redirect(302, `/?auth_error=${encodeURIComponent(errCode)}`);
      return;
    }

    const existingRefresh = decryptToken(cookies[REFRESH_COOKIE], clientSecret);
    const refreshToken = tokenJson.refresh_token || existingRefresh;

    const nextCookies = [
      serializeCookie(STATE_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
    ];

    if (!refreshToken) {
      res.setHeader('Set-Cookie', nextCookies);
      res.redirect(302, '/?auth_error=no_refresh_token');
      return;
    }

    const encrypted = encryptToken(refreshToken, clientSecret);
    nextCookies.push(
      serializeCookie(REFRESH_COOKIE, encrypted, {
        maxAge: 60 * 60 * 24 * 365, // 1 year
        httpOnly: true,
        sameSite: 'Lax',
        secure,
      }),
    );

    res.setHeader('Set-Cookie', nextCookies);
    res.redirect(302, '/?google_connected=1');
  } catch {
    res.redirect(302, '/?auth_error=token_exchange_failed');
  }
}
