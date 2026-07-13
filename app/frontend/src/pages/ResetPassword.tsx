import { useState } from 'react';
import { Link, useSearchParams, useNavigate } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Lock,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  ArrowLeft,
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

export default function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const token = searchParams.get('token') || '';

  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const allRulesPassed = PASSWORD_RULES.every((r) => r.test(password));

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!token) {
      setError(
        'Invalid reset link. Please request a new password reset from the login page.'
      );
      return;
    }

    if (!password) {
      setError('Please enter a new password');
      return;
    }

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
        url: '/api/v1/email-auth/reset-password',
        method: 'POST',
        data: { token, new_password: password },
      });

      const data = response?.data as { success: boolean; message: string };

      if (data?.success) {
        setSuccess(true);
      } else {
        setError('Something went wrong. Please try again.');
      }
    } catch (err: any) {
      const detail =
        err?.response?.data?.detail ||
        err?.message ||
        'Something went wrong. Please try again.';
      setError(detail);
    } finally {
      setSubmitting(false);
    }
  };

  // No token provided
  if (!token && !success) {
    return (
      <div className="min-h-screen bg-navy flex flex-col">
        <div className="p-6">
          <Link
            to="/"
            className="hover:opacity-80 transition-opacity inline-block"
          >
            <QaydReadyLogo tone="light" size={24} />
          </Link>
        </div>
        <div className="flex-1 flex items-center justify-center px-4 pb-16">
          <div className="w-full max-w-md">
            <div className="bg-white rounded-lg p-8 text-center space-y-4">
              <div className="mx-auto w-12 h-12 rounded-full bg-red-100 flex items-center justify-center">
                <AlertCircle className="w-6 h-6 text-red-600" />
              </div>
              <h2 className="text-lg font-heading font-bold text-navy">
                Invalid Reset Link
              </h2>
              <p className="text-sm font-body text-gray-500">
                This password reset link is invalid or missing a token. Please
                request a new one.
              </p>
              <Button
                onClick={() => navigate('/forgot-password')}
                className="w-full bg-navy text-white font-body font-semibold h-11 hover:bg-navy/90"
              >
                Request New Reset Link
              </Button>
              <Link
                to="/login"
                className="inline-flex items-center gap-1.5 text-sm font-body text-gold font-semibold hover:text-gold/80 transition-colors"
              >
                <ArrowLeft className="w-4 h-4" />
                Back to Sign In
              </Link>
            </div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-navy flex flex-col">
      {/* Header */}
      <div className="p-6">
        <Link
          to="/"
          className="hover:opacity-80 transition-opacity inline-block"
        >
          <QaydReadyLogo tone="light" size={24} />
        </Link>
      </div>

      {/* Content */}
      <div className="flex-1 flex items-center justify-center px-4 pb-16">
        <div className="w-full max-w-md">
          <div className="text-center mb-8">
            <h1 className="text-3xl font-heading font-bold text-white mb-2">
              {success ? 'Password Reset!' : 'Set New Password'}
            </h1>
            {!success && (
              <p className="font-body text-gray-400">
                Enter your new password below
              </p>
            )}
          </div>

          <div className="bg-white rounded-lg p-8 space-y-6">
            {success ? (
              <>
                {/* Success State */}
                <div className="text-center space-y-4">
                  <div className="mx-auto w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-heading font-bold text-navy mb-1">
                      Password Updated
                    </h2>
                    <p className="text-sm font-body text-gray-500">
                      Your password has been reset successfully. You can now
                      sign in with your new password.
                    </p>
                  </div>
                </div>

                <Button
                  onClick={() => navigate('/login')}
                  className="w-full bg-gold text-navy font-body font-bold text-base h-11 hover:bg-gold/90 transition-colors"
                >
                  Sign In
                </Button>
              </>
            ) : (
              <>
                {/* Error Alert */}
                {error && (
                  <div className="flex items-start gap-3 p-3 rounded-md bg-red-50 border border-red-200">
                    <AlertCircle className="w-5 h-5 text-red-500 mt-0.5 shrink-0" />
                    <p className="text-sm text-red-700 font-body">{error}</p>
                  </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-4">
                  <div className="space-y-2">
                    <label className="text-sm font-body font-medium text-navy">
                      New Password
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
                        autoFocus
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
                      Confirm New Password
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
                    Reset Password
                  </Button>
                </form>

                <div className="text-center">
                  <Link
                    to="/login"
                    className="inline-flex items-center gap-1.5 text-sm font-body text-gold font-semibold hover:text-gold/80 transition-colors"
                  >
                    <ArrowLeft className="w-4 h-4" />
                    Back to Sign In
                  </Link>
                </div>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}