import {
  REFRESH_COOKIE,
  SYNC_KEY_COOKIE,
  decryptToken,
  getGoogleCreds,
  getOrigin,
  getServerSyncConfig,
  isHttpsOrigin,
  isValidSyncKey,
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
  const { syncKey: expectedSyncKey, refreshToken: serverRefreshToken } = getServerSyncConfig();

  const headerUserTokenRaw = req.headers['x-user-token'];
  const headerUserToken = Array.isArray(headerUserTokenRaw)
    ? headerUserTokenRaw[0]
    : (headerUserTokenRaw || '').trim();

  const headerKeyRaw = req.headers['x-sync-key'];
  const headerKey = Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : (headerKeyRaw || '').trim();
  const cookieKey = (cookies[SYNC_KEY_COOKIE] || '').trim();
  const providedKey = headerKey || cookieKey;

  let refreshToken = null;
  let authMode = 'cookie';

  if (headerUserToken) {
    const decryptedUserToken = decryptToken(headerUserToken, clientSecret);
    if (decryptedUserToken) {
      refreshToken = decryptedUserToken;
      authMode = 'user_token';
      if (cookies[REFRESH_COOKIE] !== headerUserToken) {
        res.setHeader(
          'Set-Cookie',
          serializeCookie(REFRESH_COOKIE, headerUserToken, {
            maxAge: 60 * 60 * 24 * 365, // 1 year
            httpOnly: true,
            sameSite: 'Lax',
            secure,
          }),
        );
      }
    } else {
      res.status(200).json({ connected: false, invalidUserToken: true });
      return;
    }
  }

  if (!refreshToken && providedKey) {
    if (expectedSyncKey && serverRefreshToken && isValidSyncKey(providedKey, expectedSyncKey)) {
      refreshToken = serverRefreshToken;
      authMode = 'sync_key';
      if (headerKey && cookieKey !== headerKey) {
        res.setHeader(
          'Set-Cookie',
          serializeCookie(SYNC_KEY_COOKIE, headerKey, {
            maxAge: 60 * 60 * 24 * 365, // 1 year
            httpOnly: true,
            sameSite: 'Lax',
            secure,
          }),
        );
      }
    } else if (headerKey) {
      // Explicit key was supplied in request but does not match server config
      res.status(200).json({
        connected: false,
        invalidSyncKey: true,
        serverSyncConfigured: Boolean(expectedSyncKey && serverRefreshToken),
      });
      return;
    } else if (cookieKey) {
      // Stale sync key cookie; clear it and fall back to normal cookie auth
      res.setHeader(
        'Set-Cookie',
        serializeCookie(SYNC_KEY_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
      );
    }
  }

  if (!refreshToken) {
    refreshToken = decryptToken(cookies[REFRESH_COOKIE], clientSecret);
    authMode = 'cookie';
  }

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
        if (authMode === 'cookie') {
          res.setHeader(
            'Set-Cookie',
            serializeCookie(REFRESH_COOKIE, '', { maxAge: 0, httpOnly: true, secure }),
          );
        }
        res.status(200).json({ connected: false, expired: true, mode: authMode });
        return;
      }
      res.status(502).json({ connected: false, error: 'refresh_failed' });
      return;
    }

    res.status(200).json({
      connected: true,
      access_token: tokenJson.access_token,
      expires_in: tokenJson.expires_in || 3600,
      mode: authMode,
    });
  } catch {
    res.status(502).json({ connected: false, error: 'network_error' });
  }
}
