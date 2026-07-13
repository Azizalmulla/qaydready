import { useEffect } from 'react';
import { useNavigate } from 'react-router-dom';

/**
 * Legacy OIDC callback route. This app uses email/password JWT auth against
 * the FastAPI backend, so any hit to /auth/callback is unexpected and we
 * simply redirect back to the login page.
 */
export default function AuthCallback() {
  const navigate = useNavigate();

  useEffect(() => {
    navigate('/login', { replace: true });
  }, [navigate]);

  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="text-center">
        <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[#1B2A4A] mx-auto mb-4"></div>
        <p className="text-gray-600">Redirecting to login…</p>
      </div>
    </div>
  );
}