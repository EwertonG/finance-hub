import React, { Suspense, lazy } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider, CssBaseline, Box, CircularProgress } from '@mui/material';
import { QueryClientProvider } from '@tanstack/react-query';
import { queryClient } from './services/queryClient';
import { lightTheme, darkTheme } from './theme/theme';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { NotificationProvider } from './contexts/NotificationContext';
import { ThemeModeProvider, useThemeMode } from './contexts/ThemeModeContext';
import { Login } from './pages/Auth/Login';
import { Register } from './pages/Auth/Register';
import { ForgotPassword } from './pages/Auth/ForgotPassword';
import { ResetPassword } from './pages/Auth/ResetPassword';
import { MainLayout } from './layouts/MainLayout/index';
import { ServerWakeUpNotice } from './components/ServerWakeUpNotice';
import { PeriodProvider } from './contexts/PeriodContext';

const Transactions = lazy(() => import('./pages/Transactions').then((m) => ({ default: m.Transactions })));
const Dashboard = lazy(() => import('./pages/Dashboard').then((m) => ({ default: m.Dashboard })));
const Categories = lazy(() => import('./pages/Categories').then((m) => ({ default: m.Categories })));
const Debtors = lazy(() => import('./pages/Debtors').then((m) => ({ default: m.Debtors })));
const Subscriptions = lazy(() => import('./pages/Subscriptions').then((m) => ({ default: m.Subscriptions })));
const Installments = lazy(() => import('./pages/Installments').then((m) => ({ default: m.Installments })));
const Goals = lazy(() => import('./pages/Goals').then((m) => ({ default: m.Goals })));
const Profile = lazy(() => import('./pages/Profile').then((m) => ({ default: m.Profile })));

const RouteFallback: React.FC = () => (
  <Box sx={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: 240 }}>
    <CircularProgress size={28} />
  </Box>
);


const AppLoading: React.FC = () => (
  <Box
    sx={{
      minHeight: '100vh',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap: 3,
      px: 2,
    }}
  >
    <CircularProgress size={32} />
    <Box sx={{ maxWidth: 480, width: '100%' }}>
      <ServerWakeUpNotice />
    </Box>
  </Box>
);

const PrivateRoute: React.FC<{ children: React.ReactElement }> = ({ children }) => {
  const { isAuthenticated, loading } = useAuth();

  if (loading) {
    return <AppLoading />;
  }

  return isAuthenticated ? children : <Navigate to="/login" replace />;
};

const AppRoutes: React.FC = () => {
  const { mode } = useThemeMode();
  const theme = mode === 'dark' ? darkTheme : lightTheme;

  return (
    <ThemeProvider theme={theme}>
      <CssBaseline />
      <NotificationProvider>
      <AuthProvider>
        <PeriodProvider>
          <BrowserRouter>
            <Suspense fallback={<RouteFallback />}>
              <Routes>
                {/* Login/Cadastro têm identidade visual própria e fixa (fundo
                    claro, painel verde) — não devem herdar o modo escuro do
                    resto do app, então rodam sob um ThemeProvider aninhado
                    sempre claro. */}
                <Route
                  path="/login"
                  element={
                    <ThemeProvider theme={lightTheme}>
                      <Login />
                    </ThemeProvider>
                  }
                />
                <Route
                  path="/register"
                  element={
                    <ThemeProvider theme={lightTheme}>
                      <Register />
                    </ThemeProvider>
                  }
                />
                <Route
                  path="/forgot-password"
                  element={
                    <ThemeProvider theme={lightTheme}>
                      <ForgotPassword />
                    </ThemeProvider>
                  }
                />
                <Route
                  path="/reset-password"
                  element={
                    <ThemeProvider theme={lightTheme}>
                      <ResetPassword />
                    </ThemeProvider>
                  }
                />

                <Route
                  path="/"
                  element={
                    <PrivateRoute>
                      <MainLayout />
                    </PrivateRoute>
                  }
                >
                  <Route index element={<Dashboard />} />
                  <Route path="transactions" element={<Transactions/>} />
                  <Route path="categories" element={<Categories />} />
                  <Route path="debtors" element={<Debtors />} />
                  <Route path="subscriptions" element={<Subscriptions />} />
                  <Route path="installments" element={<Installments />} />
                  <Route path="goals" element={<Goals />} />
                  <Route path="profile" element={<Profile />} />
                </Route>

                <Route path="*" element={<Navigate to="/login" replace />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </PeriodProvider>
      </AuthProvider>
      </NotificationProvider>
    </ThemeProvider>
  );
};

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeModeProvider>
        <AppRoutes />
      </ThemeModeProvider>
    </QueryClientProvider>
  );
}

export default App;