import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Mail,
  Loader2,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  Copy,
  Check,
} from 'lucide-react';
import { client } from '@/lib/api';
import QaydReadyLogo from '@/components/QaydReadyLogo';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);
  const [resetLink, setResetLink] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (!email.trim()) {
      setError('Please enter your email address');
      return;
    }

    setSubmitting(true);
    try {
      const response = await client.apiCall.invoke({
        url: '/api/v1/email-auth/forgot-password',
        method: 'POST',
        data: { email: email.trim() },
      });

      const data = response?.data as {
        success: boolean;
        message: string;
        reset_link?: string;
      };

      if (data?.success) {
        setSuccess(true);
        if (data.reset_link) {
          setResetLink(data.reset_link);
        }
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

  const handleCopy = async () => {
    if (resetLink) {
      await navigator.clipboard.writeText(resetLink);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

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
              Reset Your Password
            </h1>
            <p className="font-body text-gray-400">
              Enter your email and we'll generate a reset link
            </p>
          </div>

          <div className="bg-white rounded-lg p-8 space-y-6">
            {!success ? (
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
                      Email Address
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
                        autoFocus
                      />
                    </div>
                  </div>

                  <Button
                    type="submit"
                    disabled={submitting}
                    className="w-full bg-navy text-white font-body font-semibold text-base h-11 hover:bg-navy/90 transition-colors"
                  >
                    {submitting ? (
                      <Loader2 className="w-5 h-5 mr-2 animate-spin" />
                    ) : null}
                    Send Reset Link
                  </Button>
                </form>
              </>
            ) : (
              <>
                {/* Success State */}
                <div className="text-center space-y-4">
                  <div className="mx-auto w-12 h-12 rounded-full bg-green-100 flex items-center justify-center">
                    <CheckCircle2 className="w-6 h-6 text-green-600" />
                  </div>
                  <div>
                    <h2 className="text-lg font-heading font-bold text-navy mb-1">
                      Check Your Email
                    </h2>
                    <p className="text-sm font-body text-gray-500">
                      If an account exists for{' '}
                      <span className="font-semibold text-navy">{email}</span>,
                      a password reset link has been generated.
                    </p>
                  </div>
                </div>

                {/* Show reset link in development */}
                {resetLink && (
                  <div className="space-y-3">
                    <div className="p-3 rounded-md bg-amber-50 border border-amber-200">
                      <p className="text-xs font-body text-amber-700 mb-2 font-semibold">
                        🔧 Development Mode — Reset Link:
                      </p>
                      <div className="flex items-center gap-2">
                        <code className="text-xs bg-white px-2 py-1 rounded border border-amber-200 flex-1 break-all text-navy">
                          {resetLink}
                        </code>
                        <button
                          onClick={handleCopy}
                          className="shrink-0 p-1.5 rounded hover:bg-amber-100 transition-colors"
                          title="Copy link"
                        >
                          {copied ? (
                            <Check className="w-4 h-4 text-green-600" />
                          ) : (
                            <Copy className="w-4 h-4 text-amber-600" />
                          )}
                        </button>
                      </div>
                    </div>

                    <Button
                      onClick={() => {
                        // Extract the path from the full URL
                        const url = new URL(resetLink);
                        window.location.href =
                          url.pathname + url.search;
                      }}
                      className="w-full bg-gold text-navy font-body font-bold text-base h-11 hover:bg-gold/90 transition-colors"
                    >
                      Open Reset Link
                    </Button>
                  </div>
                )}

                <Button
                  variant="outline"
                  onClick={() => {
                    setSuccess(false);
                    setResetLink(null);
                    setEmail('');
                  }}
                  className="w-full border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
                >
                  Try a different email
                </Button>
              </>
            )}

            {/* Back to Login */}
            <div className="text-center">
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
    </div>
  );
}