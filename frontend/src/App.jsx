// App.jsx — VERITAS v2 — Full router rewrite
import React, { lazy, Suspense } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { LanguageProvider } from './contexts/LanguageContext.jsx';
import { ThemeProvider } from './contexts/ThemeContext.jsx';
import { ToastProvider } from './contexts/ToastContext.jsx';
import { AuthProvider, useAuth } from './contexts/AuthContext.jsx';

import LoginPage from './pages/LoginPage.jsx';
import PublicLandingPage from './pages/PublicLandingPage.jsx';
import OverviewPage from './pages/OverviewPage.jsx';
import TextInvestigationPage from './pages/TextInvestigationPage.jsx';
import URLInvestigationPage from './pages/URLInvestigationPage.jsx';
import ImageInvestigationPage from './pages/ImageInvestigationPage.jsx';
import AudioInvestigationPage from './pages/AudioInvestigationPage.jsx';
import AIDetectionPage from './pages/AIDetectionPage.jsx';
import ResultsPage from './pages/ResultsPage.jsx';
import HistoryPage from './pages/HistoryPage.jsx';
import SettingsPage from './pages/SettingsPage.jsx';

const ClaspPage = lazy(() => import('./pages/ClaspPage.jsx'));

function ProtectedRoute({ children }) {
  const { isAuthenticated } = useAuth();
  const location = useLocation();
  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  return children;
}

function AppRoutes() {
  const { isAuthenticated } = useAuth();
  return (
    <Routes>
      <Route path="/login" element={isAuthenticated ? <Navigate to="/overview" replace /> : <LoginPage />} />
      <Route path="/" element={isAuthenticated ? <Navigate to="/overview" replace /> : <PublicLandingPage />} />

      <Route path="/overview" element={<ProtectedRoute><OverviewPage /></ProtectedRoute>} />
      <Route path="/investigate/text" element={<ProtectedRoute><TextInvestigationPage /></ProtectedRoute>} />
      <Route path="/investigate/url" element={<ProtectedRoute><URLInvestigationPage /></ProtectedRoute>} />
      <Route path="/investigate/image" element={<ProtectedRoute><ImageInvestigationPage /></ProtectedRoute>} />
      <Route path="/investigate/audio" element={<ProtectedRoute><AudioInvestigationPage /></ProtectedRoute>} />
      <Route path="/ai-detection" element={<ProtectedRoute><AIDetectionPage /></ProtectedRoute>} />
      <Route path="/research/clasp" element={
        <ProtectedRoute>
          <Suspense fallback={<p role="status">Loading CLASP Evaluation Lab…</p>}>
            <ClaspPage />
          </Suspense>
        </ProtectedRoute>
      } />
      <Route path="/results/:id" element={<ProtectedRoute><ResultsPage /></ProtectedRoute>} />
      <Route path="/history" element={<ProtectedRoute><HistoryPage /></ProtectedRoute>} />
      <Route path="/settings" element={<ProtectedRoute><SettingsPage /></ProtectedRoute>} />

      {/* Legacy redirects from old routes */}
      <Route path="/analyze" element={<Navigate to="/investigate/text" replace />} />
      <Route path="*" element={<Navigate to={isAuthenticated ? '/overview' : '/login'} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <ThemeProvider>
      <AuthProvider>
        <LanguageProvider>
          <ToastProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </ToastProvider>
        </LanguageProvider>
      </AuthProvider>
    </ThemeProvider>
  );
}
