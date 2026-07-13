import { useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Mail,
  Lock,
  User,
  Loader2,
  AlertCircle,
  Eye,
  EyeOff,
  CheckCircle2,
} from 'lucide-react';
import { client } from '@/lib/api';
import QaydReadyLogo from '@/components/QaydReadyLogo';

/** Password strength requirements */
const PASSWORD_RULES = [
  { label: 'At least 8 characters', test: (p: string) => p.length >= 8 },
  { label: 'One uppercase letter', test: (p: string) => /[A-Z]/.test(p) },
  { label: 'One lowercase letter', test: (p: string) => /[a-z]/.test(p) },
  { label: 'One number', test: (p: string) => /\d/.test(p) },
];

export default function SignUpPage() {
  const { login, user, loading: authLoading, refetch } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // If already logged in, redirect to dashboard
  if (!authLoading && user) {
    navigate('/dashboard', { replace: true });
    return null;
  }

  const handleGoogleSignUp = async () => {
    setSubmitting(true);
    setError(null);
    try {
      await login();
    } catch {
      setError('Google sign-up failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleEmailSignUp = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    // Client-side validation
    if (!name.trim()) {
      setError('Please enter your full name');
      return;
    }
    if (!email.trim()) {
      setError('Please enter your email address');
      return;
    }
    if (!password) {
      setError('Please enter a password');
      return;
    }

    // Check all password rules
    const failedRule = PASSWORD_RULES.find((r) => !r.test(password));
    if (failedRule) {
      setError(`Password requirement: ${failedRule.label.toLowerCase()}`);
      return;
    }

    if (password !== confirmPassword) {
      setError('Passwords do not match');
      return;
    }

    setSubmitting(true);
    try {
      const response = await client.apiCall.invoke({
        url: '/api/v1/email-auth/signup',
        method: 'POST',
        data: { email: email.trim(), password, name: name.trim() },
      });

      const data = response?.data;
      if (data?.token) {
        // Store the token in localStorage using the key the web-sdk expects
        localStorage.setItem('token', data.token);
        localStorage.setItem('isLougOutManual', 'false');
        // Full page reload so the SDK re-initializes with the new token
        window.location.href = '/dashboard';
        return;
      } else {
        setError('Registration failed. Please try again.');
      }
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.message ||
        'Registration failed. Please try again.';
      setError(detail);
    } finally {
      setSubmitting(false);
    }
  };

  const allRulesPassed = PASSWORD_RULES.every((r) => r.test(password));

  return (
    <div className="min-h-screen bg-navy flex flex-col">
      {/* Header */}
      <div className="p-6">
        <Link
          to="/"
          className="text-xl font-heading font-bold text-gold hover:opacity-80 transition-opacity"
        >
          <QaydReadyLogo tone="light" size={24} />
        </Link>
      </div>

      {/* Sign Up Card */}
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-heading font-bold text-white mb-2">
              Create Your Account
            </h1>
            <p className="font-body text-gray-400">
              Start automating your invoice workflow today
            </p>
          </div>

          <div className="bg-white rounded-lg p-8 space-y-6">
            {/* Error Alert */}
            {error && (
              <div className="flex items-start gap-3 p-3 rounded-md bg-red-50 border border-red-200">
                <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
                <p className="text-sm text-red-700 font-body">{error}</p>
              </div>
            )}

            {/* Google Button */}
            <Button
              onClick={handleGoogleSignUp}
              disabled={submitting}
              className="w-full bg-white text-navy border-2 border-navy/20 font-body font-semibold text-base h-12 hover:bg-gray-50 transition-colors"
            >
              {submitting ? (
                <Loader2 className="w-5 h-5 mr-3 animate-spin" />
              ) : (
                <svg className="w-5 h-5 mr-3" viewBox="0 0 24 24">
                  <path
                    fill="#4285F4"
                    d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92a5.06 5.06 0 0 1-2.2 3.32v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.1z"
                  />
                  <path
                    fill="#34A853"
                    d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
                  />
                  <path
                    fill="#FBBC05"
                    d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
                  />
                  <path
                    fill="#EA4335"
                    d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
                  />
                </svg>
              )}
              Continue with Google
            </Button>

            {/* Divider */}
            <div className="relative">
              <div className="absolute inset-0 flex items-center">
                <div className="w-full border-t border-gray-200" />
              </div>
              <div className="relative flex justify-center text-sm">
                <span className="px-4 bg-white font-body text-gray-400">
                  or sign up with email
                </span>
              </div>
            </div>

            {/* Email/Password Form */}
            <form onSubmit={handleEmailSignUp} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-body font-medium text-navy">
                  Full Name
                </label>
                <div className="relative">
                  <User className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type="text"
                    placeholder="John Doe"
                    value={name}
                    onChange={(e) => {
                      setName(e.target.value);
                      if (error) setError(null);
                    }}
                    className="pl-10 h-11 border-navy/20 font-body focus:border-gold focus:ring-gold"
                    autoComplete="name"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-body font-medium text-navy">
                  Email
                </label>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type="email"
                    placeholder="you@company.com"
                    value={email}
                    onChange={(e) => {
                      setEmail(e.target.value);
                      if (error) setError(null);
                    }}
                    className="pl-10 h-11 border-navy/20 font-body focus:border-gold focus:ring-gold"
                    autoComplete="email"
                  />
                </div>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-body font-medium text-navy">
                  Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={password}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="pl-10 pr-10 h-11 border-navy/20 font-body focus:border-gold focus:ring-gold"
                    autoComplete="new-password"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                    tabIndex={-1}
                  >
                    {showPassword ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>

                {/* Password strength indicators */}
                {password.length > 0 && (
                  <div className="space-y-1 pt-1">
                    {PASSWORD_RULES.map((rule) => {
                      const passed = rule.test(password);
                      return (
                        <div
                          key={rule.label}
                          className="flex items-center gap-2"
                        >
                          <CheckCircle2
                            className={`w-3.5 h-3.5 ${
                              passed ? 'text-green-500' : 'text-gray-300'
                            }`}
                          />
                          <span
                            className={`text-xs font-body ${
                              passed ? 'text-green-600' : 'text-gray-400'
                            }`}
                          >
                            {rule.label}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-body font-medium text-navy">
                  Confirm Password
                </label>
                <div className="relative">
                  <Lock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                  <Input
                    type={showPassword ? 'text' : 'password'}
                    placeholder="••••••••"
                    value={confirmPassword}
                    onChange={(e) => {
                      setConfirmPassword(e.target.value);
                      if (error) setError(null);
                    }}
                    className="pl-10 h-11 border-navy/20 font-body focus:border-gold focus:ring-gold"
                    autoComplete="new-password"
                  />
                </div>
                {confirmPassword && password !== confirmPassword && (
                  <p className="text-xs text-red-500 font-body">
                    Passwords do not match
                  </p>
                )}
              </div>
              <Button
                type="submit"
                disabled={submitting || !allRulesPassed}
                className="w-full bg-gold text-navy font-body font-bold text-base h-11 hover:bg-gold/90 transition-colors disabled:opacity-50"
              >
                {submitting ? (
                  <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                ) : null}
                Create Account
              </Button>
            </form>

            {/* Login Link */}
            <p className="text-center text-sm font-body text-gray-500">
              Already have an account?{' '}
              <Link
                to="/login"
                className="text-gold font-semibold hover:text-gold/80 transition-colors"
              >
                Sign In
              </Link>
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}