import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ErrorBoundary } from './components/common/ErrorBoundary';
import { ToastContainer } from './components/common/ToastContainer';

import { LandingPage } from './pages/public/LandingPage';
import {
  ForgotPasswordPage,
  ProfileSetupPage,
  ResetPasswordPage,
  SignInPage,
  SignUpPage,
  VerifyEmailPage,
} from './pages/auth/AuthPages';
import { DashboardPage } from './pages/dashboard/DashboardPage';
import { FeedPage } from './pages/community/FeedPage';
import { ExplorePage } from './pages/profiles/ExplorePage';
import { ProfilePage } from './pages/profiles/ProfilePage';
import { MessagesPage } from './pages/messages/MessagesPage';
import { ProjectsPage } from './pages/projects/ProjectsPage';
import { CommunitiesPage } from './pages/communities/CommunitiesPage';
import { QuestionsPage } from './pages/questions/QuestionsPage';
import { OpportunitiesPage } from './pages/opportunities/OpportunitiesPage';
import { ResourcesPage } from './pages/resources/ResourcesPage';
import { NotificationsPage } from './pages/notifications/NotificationsPage';
import { SettingsPage } from './pages/settings/SettingsPage';
import { AdminPage } from './pages/admin/AdminPage';

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#0B0D12] text-slate-600 dark:text-slate-300 text-sm">
        Loading Programmers Hub...
      </div>
    );
  }
  if (!user) {
    return <Navigate to="/auth/signin" replace />;
  }
  return <>{children}</>;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/auth/signup" element={<SignUpPage />} />
      <Route path="/auth/signin" element={<SignInPage />} />
      <Route path="/auth/forgot-password" element={<ForgotPasswordPage />} />
      <Route path="/auth/reset-password" element={<ResetPasswordPage />} />
      <Route path="/auth/verify-email" element={<VerifyEmailPage />} />
      <Route
        path="/auth/profile-setup"
        element={
          <ProtectedRoute>
            <ProfileSetupPage />
          </ProtectedRoute>
        }
      />

      {/* Community Discovery (Accessible publicly or logged in) */}
      <Route path="/explore" element={<ExplorePage />} />
      <Route path="/feed" element={<FeedPage />} />
      <Route path="/projects" element={<ProjectsPage />} />
      <Route path="/communities" element={<CommunitiesPage />} />
      <Route path="/communities/:slug" element={<CommunitiesPage />} />
      <Route path="/questions" element={<QuestionsPage />} />
      <Route path="/opportunities" element={<OpportunitiesPage />} />
      <Route path="/resources" element={<ResourcesPage />} />
      <Route path="/profile/:username" element={<ProfilePage />} />

      {/* Protected Member Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/messages"
        element={
          <ProtectedRoute>
            <MessagesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/notifications"
        element={
          <ProtectedRoute>
            <NotificationsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute>
            <AdminPage />
          </ProtectedRoute>
        }
      />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <BrowserRouter>
          <AppRoutes />
          <ToastContainer />
        </BrowserRouter>
      </AuthProvider>
    </ErrorBoundary>
  );
}

export default App;
