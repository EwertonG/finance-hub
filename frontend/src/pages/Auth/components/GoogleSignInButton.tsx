import React, { useState } from 'react';
import { Box, Divider, Typography } from '@mui/material';
import { GoogleOAuthProvider, GoogleLogin } from '@react-oauth/google';
import { useNavigate } from 'react-router-dom';
import { api } from '../../../services/api';
import { useAuth } from '../../../contexts/AuthContext';

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID as string | undefined;

interface GoogleSignInButtonProps {
  // "signin_with" = "Fazer login com o Google"; "signup_with" = "Cadastrar-se com o Google".
  text: 'signin_with' | 'signup_with';
  onError: (message: string) => void;
}

// O botão do Google devolve um ID token (credential). Ele é enviado ao backend,
// que valida com o Google e responde com o mesmo JWT do login por senha, então
// o restante do app não precisa saber de onde o usuário veio.
export const GoogleSignInButton: React.FC<GoogleSignInButtonProps> = ({ text, onError }) => {
  const navigate = useNavigate();
  const { signIn } = useAuth();
  const [busy, setBusy] = useState(false);

  // Sem Client ID configurado o recurso fica desligado e o botão nem aparece.
  if (!GOOGLE_CLIENT_ID) {
    return null;
  }

  async function handleSuccess(credential: string | undefined) {
    if (!credential) {
      onError('Não foi possível obter a credencial do Google. Tente novamente.');
      return;
    }

    setBusy(true);
    try {
      const response = await api.post('/auth/google', { credential });
      const { token, user } = response.data;
      signIn(token, user);
      navigate('/');
    } catch (err: any) {
      onError(err.response?.data?.error || 'Erro ao entrar com Google. Tente novamente.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <GoogleOAuthProvider clientId={GOOGLE_CLIENT_ID} locale="pt-BR">
      <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, my: 0.5 }}>
        <Divider sx={{ flex: 1 }} />
        <Typography variant="caption" sx={{ color: '#94A3B8' }}>
          ou
        </Typography>
        <Divider sx={{ flex: 1 }} />
      </Box>

      <Box
        sx={{
          display: 'flex',
          justifyContent: 'center',
          opacity: busy ? 0.5 : 1,
          pointerEvents: busy ? 'none' : 'auto',
        }}
      >
        <GoogleLogin
          onSuccess={(response) => handleSuccess(response.credential)}
          onError={() => onError('Não foi possível entrar com o Google. Tente novamente.')}
          text={text}
          size="large"
          shape="rectangular"
          theme="outline"
        />
      </Box>
    </GoogleOAuthProvider>
  );
};