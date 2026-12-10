import crypto from 'node:crypto';
import {
  GOOGLE_SCOPES,
  STATE_COOKIE,
  getGoogleCreds,
  getOrigin,
  isHttpsOrigin,
  serializeCookie,
} from '../_lib/authHelpers.js';

export default function handler(req, res) {
  const origin = getOrigin(req);
  const { clientId, clientSecret } = getGoogleCreds();

  if (!clientId || !clientSecret) {
    res.redirect(302, '/?auth_error=missing_server_env');
    return;
  }

  const state = crypto.randomBytes(24).toString('hex');
  const secure = isHttpsOrigin(origin);

  res.setHeader(
    'Set-Cookie',
    serializeCookie(STATE_COOKIE, state, {
      maxAge: 600,
      httpOnly: true,
      sameSite: 'Lax',
      secure,
    }),
  );

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/auth/callback`,
    response_type: 'code',
    scope: GOOGLE_SCOPES,
    access_type: 'offline',
    prompt: 'consent select_account',
    include_granted_scopes: 'true',
    state,
  });

  res.redirect(302, `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`);
}
