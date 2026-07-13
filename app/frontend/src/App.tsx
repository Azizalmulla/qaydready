import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { BrowserRouter, Routes, Route } from 'react-router-dom';
import { AuthProvider } from '@/contexts/AuthContext';
import { I18nProvider } from '@/contexts/I18nContext';
import ProtectedRoute from '@/components/ProtectedRoute';
import Index from './pages/Index';
import Demo from './pages/Demo';
import Dashboard from './pages/Dashboard';
import InvoiceDetail from './pages/InvoiceDetail';
import ClientDetail from './pages/ClientDetail';
import FirmAdminDashboard from './pages/FirmAdminDashboard';
import FirmSettings from './pages/FirmSettings';
import SuperAdminDashboard from './pages/SuperAdminDashboard';
import AuthCallback from './pages/AuthCallback';
import AuthError from './pages/AuthError';
import Login from './pages/Login';
import SignUp from './pages/SignUp';
import ForgotPassword from './pages/ForgotPassword';
import ResetPassword from './pages/ResetPassword';
import AcceptFirmInvite from './pages/AcceptFirmInvite';

const queryClient = new QueryClient();

const AppRoutes = () => (
  <Routes>
    <Route path="/" element={<Index />} />
    <Route path="/demo" element={<Demo />} />
    <Route path="/login" element={<Login />} />
    <Route path="/signup" element={<SignUp />} />
    <Route path="/forgot-password" element={<ForgotPassword />} />
    <Route path="/reset-password" element={<ResetPassword />} />
    <Route
      path="/dashboard"
      element={
        <ProtectedRoute>
          <Dashboard />
        </ProtectedRoute>
      }
    />
    <Route
      path="/invoice/:id"
      element={
        <ProtectedRoute>
          <InvoiceDetail />
        </ProtectedRoute>
      }
    />
    <Route
      path="/clients/:id"
      element={
        <ProtectedRoute>
          <ClientDetail />
        </ProtectedRoute>
      }
    />
    <Route
      path="/firm-admin"
      element={
        <ProtectedRoute>
          <FirmAdminDashboard />
        </ProtectedRoute>
      }
    />
    <Route
      path="/firm-settings"
      element={
        <ProtectedRoute>
          <FirmSettings />
        </ProtectedRoute>
      }
    />
    <Route
      path="/super-admin"
      element={
        <ProtectedRoute>
          <SuperAdminDashboard />
        </ProtectedRoute>
      }
    />
    <Route path="/auth/callback" element={<AuthCallback />} />
    <Route path="/auth/error" element={<AuthError />} />
    <Route path="/accept-firm-invite" element={<AcceptFirmInvite />} />
  </Routes>
);

const App = () => (
  <QueryClientProvider client={queryClient}>
    <I18nProvider>
      <AuthProvider>
        <TooltipProvider>
          <Toaster />
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </TooltipProvider>
      </AuthProvider>
    </I18nProvider>
  </QueryClientProvider>
);

export default App;
export { AppRoutes };