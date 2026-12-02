import { OAuth2Client } from 'google-auth-library';

export interface GoogleProfile {
  googleId: string;
  email: string;
  emailVerified: boolean;
  name: string | null;
}

// O login com Google só funciona se o servidor souber o Client ID do app
// (criado no Google Cloud Console). Sem ele a rota responde 503.
export function isGoogleLoginEnabled(): boolean {
  return Boolean(process.env.GOOGLE_CLIENT_ID);
}

let client: OAuth2Client | null = null;

// Valida o ID token (JWT) que o botão do Google entrega ao frontend: confere a
// assinatura com as chaves públicas do Google, a validade (exp), o emissor e,
// principalmente, a audiência (aud) — que precisa ser o NOSSO Client ID, senão
// um token emitido para outro app seria aceito aqui.
export async function verifyGoogleIdToken(idToken: string): Promise<GoogleProfile> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) {
    throw new Error('GOOGLE_CLIENT_ID não configurado.');
  }

  client ??= new OAuth2Client();

  const ticket = await client.verifyIdToken({ idToken, audience: clientId });
  const payload = ticket.getPayload();

  if (!payload?.sub || !payload.email) {
    throw new Error('Token do Google sem dados de perfil.');
  }

  return {
    googleId: payload.sub,
    email: payload.email,
    emailVerified: payload.email_verified === true,
    name: payload.name ?? null,
  };
}