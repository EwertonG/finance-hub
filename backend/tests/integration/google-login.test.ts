import { describe, it, expect, beforeEach, vi } from 'vitest';
import { api, resetDatabase, createUser } from '../helpers/api.js';

// Não chamamos o Google nos testes: o verificador é trocado por um falso que
// devolve (ou rejeita) o que cada teste configurar.
const verifyGoogleIdToken = vi.hoisted(() => vi.fn());

vi.mock('../../src/lib/googleAuth.js', () => ({
  isGoogleLoginEnabled: () => true,
  verifyGoogleIdToken,
}));

function googleProfile(overrides: Partial<{ googleId: string; email: string; emailVerified: boolean; name: string | null }> = {}) {
  return {
    googleId: 'google-sub-123',
    email: 'maria@gmail.com',
    emailVerified: true,
    name: 'Maria Souza',
    ...overrides,
  };
}

beforeEach(async () => {
  await resetDatabase();
  verifyGoogleIdToken.mockReset();
});

describe('login com Google', () => {
  it('cria a conta no primeiro acesso, com as categorias padrão e um token válido', async () => {
    verifyGoogleIdToken.mockResolvedValue(googleProfile());

    const response = await api.post('/auth/google').send({ credential: 'token-do-google' });

    expect(response.status).toBe(200);
    expect(response.body.user).toMatchObject({ name: 'Maria Souza', email: 'maria@gmail.com' });

    const auth = { Authorization: `Bearer ${response.body.token}` };
    const me = await api.get('/auth/me').set(auth);
    expect(me.status).toBe(200);
    expect(me.body.user.email).toBe('maria@gmail.com');

    const categories = await api.get('/categories').set(auth);
    expect(categories.body).toHaveLength(7);
  });

  it('no segundo acesso entra na mesma conta, sem duplicar', async () => {
    verifyGoogleIdToken.mockResolvedValue(googleProfile());

    const first = await api.post('/auth/google').send({ credential: 'a' });
    const second = await api.post('/auth/google').send({ credential: 'b' });

    expect(second.status).toBe(200);
    expect(second.body.user.id).toBe(first.body.user.id);
  });

  it('vincula ao cadastro existente com o mesmo e-mail, mantendo a senha funcionando', async () => {
    await createUser({ name: 'Maria', email: 'maria@gmail.com', password: 'Senha@123' });
    verifyGoogleIdToken.mockResolvedValue(googleProfile());

    const google = await api.post('/auth/google').send({ credential: 'token' });
    expect(google.status).toBe(200);

    const password = await api.post('/auth/login').send({ email: 'maria@gmail.com', password: 'Senha@123' });
    expect(password.status).toBe(200);
    expect(password.body.user.id).toBe(google.body.user.id);
  });

  it('recusa quando o Google não garante que o e-mail foi verificado', async () => {
    verifyGoogleIdToken.mockResolvedValue(googleProfile({ emailVerified: false }));

    const response = await api.post('/auth/google').send({ credential: 'token' });

    expect(response.status).toBe(401);
  });

  it('recusa token inválido ou expirado', async () => {
    verifyGoogleIdToken.mockRejectedValue(new Error('Token used too late'));

    const response = await api.post('/auth/google').send({ credential: 'token-ruim' });

    expect(response.status).toBe(401);
  });

  it('exige o campo credential', async () => {
    const response = await api.post('/auth/google').send({});

    expect(response.status).toBe(400);
  });

  it('conta criada pelo Google não entra com senha nem consegue trocar a senha atual', async () => {
    verifyGoogleIdToken.mockResolvedValue(googleProfile());
    const google = await api.post('/auth/google').send({ credential: 'token' });

    const passwordLogin = await api.post('/auth/login').send({ email: 'maria@gmail.com', password: 'Senha@123' });
    expect(passwordLogin.status).toBe(400);

    const change = await api
      .put('/auth/me/password')
      .set({ Authorization: `Bearer ${google.body.token}` })
      .send({ currentPassword: 'qualquer', newPassword: 'Nova@12345' });
    expect(change.status).toBe(400);
    expect(change.body.error).toContain('Google');
  });

  it('não vincula um e-mail que já pertence a outra conta Google', async () => {
    verifyGoogleIdToken.mockResolvedValueOnce(googleProfile({ googleId: 'sub-A' }));
    await api.post('/auth/google').send({ credential: 'a' });

    verifyGoogleIdToken.mockResolvedValueOnce(googleProfile({ googleId: 'sub-B' }));
    const response = await api.post('/auth/google').send({ credential: 'b' });

    expect(response.status).toBe(400);
  });
});