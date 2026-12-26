import {
  REFRESH_COOKIE,
  SYNC_KEY_COOKIE,
  decryptToken,
  getGoogleCreds,
  getServerSyncConfig,
  isValidSyncKey,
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
  const { syncKey: expectedSyncKey, refreshToken: serverRefreshToken } = getServerSyncConfig();

  let refreshToken = decryptToken(cookies[REFRESH_COOKIE], clientSecret);

  if (!refreshToken && expectedSyncKey && serverRefreshToken) {
    const headerKeyRaw = req.headers['x-sync-key'];
    const headerKey = Array.isArray(headerKeyRaw) ? headerKeyRaw[0] : (headerKeyRaw || '').trim();
    const cookieKey = (cookies[SYNC_KEY_COOKIE] || '').trim();
    const candidate = headerKey || cookieKey;
    if (isValidSyncKey(candidate, expectedSyncKey)) {
      refreshToken = serverRefreshToken;
    }
  }

  if (!refreshToken) {
    res.status(401).json({
      ok: false,
      error: 'not_authenticated',
    });
    return;
  }

  res.status(200).json({
    ok: true,
    refreshToken,
    serverSyncConfigured: Boolean(expectedSyncKey && serverRefreshToken),
  });
}
