import { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Loader2, CheckCircle2, XCircle, Building2 } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';

interface InvitePreview {
  valid: boolean;
  firm_name: string | null;
  invitee_email: string | null;
  status: 'pending' | 'accepted' | 'expired' | 'invalid';
  message?: string | null;
}

interface AcceptResponse {
  success: boolean;
  firm_id: number;
  firm_name: string;
  message: string;
}

/**
 * Accept Firm Invite page.
 *
 * Opened by recipients from the invite link:
 *   https://.../accept-firm-invite?token=<token>
 *
 * - Fetches invite metadata via the public preview endpoint.
 * - If user is not authenticated: redirects them to /login (and back here after).
 * - If authenticated: shows the firm name and lets the user accept.
 * - On success: navigates to the firm admin dashboard.
 */
const AcceptFirmInvite = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { user, loading: authLoading } = useAuth();

  const token = (searchParams.get('token') || '').trim();

  const [previewLoading, setPreviewLoading] = useState(true);
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [accepting, setAccepting] = useState(false);
  const [acceptError, setAcceptError] = useState<string | null>(null);

  // Fetch invite preview metadata
  useEffect(() => {
    let cancelled = false;

    const fetchPreview = async () => {
      if (!token) {
        if (!cancelled) {
          setPreview({
            valid: false,
            firm_name: null,
            invitee_email: null,
            status: 'invalid',
            message: 'Missing invite token in URL.',
          });
          setPreviewLoading(false);
        }
        return;
      }

      try {
        const resp = await client.apiCall.invoke({
          method: 'GET',
          url: `/api/v1/super-admin/firm-invites/preview?token=${encodeURIComponent(token)}`,
          data: {},
        });
        if (!cancelled) {
          setPreview(resp.data as InvitePreview);
        }
      } catch (err: unknown) {
        console.error('Invite preview error:', err);
        if (!cancelled) {
          setPreview({
            valid: false,
            firm_name: null,
            invitee_email: null,
            status: 'invalid',
            message: 'Unable to validate this invite link.',
          });
        }
      } finally {
        if (!cancelled) setPreviewLoading(false);
      }
    };

    fetchPreview();
    return () => {
      cancelled = true;
    };
  }, [token]);

  const handleSignInToAccept = () => {
    const redirect = `/accept-firm-invite?token=${encodeURIComponent(token)}`;
    navigate(`/login?redirect=${encodeURIComponent(redirect)}`);
  };

  const handleSignUpToAccept = () => {
    const redirect = `/accept-firm-invite?token=${encodeURIComponent(token)}`;
    navigate(`/signup?redirect=${encodeURIComponent(redirect)}`);
  };

  const handleAccept = async () => {
    if (!token || !user) return;
    setAccepting(true);
    setAcceptError(null);
    try {
      const resp = await client.apiCall.invoke({
        method: 'POST',
        url: '/api/v1/super-admin/firm-invites/accept',
        data: { token },
      });
      const payload = resp.data as AcceptResponse;
      toast.success(payload.message || 'Invite accepted');
      navigate('/firm-admin');
    } catch (err: unknown) {
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data?.detail ||
        'Failed to accept invite. Please try again.';
      setAcceptError(detail);
      toast.error(detail);
    } finally {
      setAccepting(false);
    }
  };

  // ── Render states ────────────────────────────────────────────────────────

  if (previewLoading || authLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md w-full">
          <CardContent className="flex items-center justify-center py-16">
            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
            <span className="ml-3 text-gray-700">Loading invite…</span>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Invalid / expired / already-accepted invite
  if (!preview || !preview.valid) {
    const title =
      preview?.status === 'accepted'
        ? 'Invite already accepted'
        : preview?.status === 'expired'
        ? 'Invite expired'
        : 'Invalid invite';
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <div className="flex items-center space-x-3">
              <XCircle className="h-7 w-7 text-red-500" />
              <CardTitle>{title}</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <p className="text-gray-600">
              {preview?.message ||
                'This invite link is not valid. Please ask your administrator to send a new one.'}
            </p>
            <Button variant="outline" onClick={() => navigate('/')}>
              Back to Home
            </Button>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Valid but user is not logged in yet
  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
        <Card className="max-w-md w-full">
          <CardHeader>
            <div className="flex items-center space-x-3">
              <Building2 className="h-7 w-7 text-blue-600" />
              <CardTitle>You've been invited</CardTitle>
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            <div className="rounded-md bg-blue-50 border border-blue-100 p-4">
              <p className="text-sm text-blue-900">
                You've been invited to join{' '}
                <span className="font-semibold">{preview.firm_name}</span> as a firm
                administrator.
              </p>
              {preview.invitee_email && (
                <p className="mt-1 text-xs text-blue-800">
                  This invite was sent to{' '}
                  <span className="font-medium">{preview.invitee_email}</span>
                </p>
              )}
            </div>

            <p className="text-sm text-gray-600">
              Sign in or create an account to accept this invite.
            </p>

            <div className="flex flex-col sm:flex-row gap-2">
              <Button className="flex-1" onClick={handleSignInToAccept}>
                Sign in
              </Button>
              <Button
                variant="outline"
                className="flex-1"
                onClick={handleSignUpToAccept}
              >
                Create account
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>
    );
  }

  // Logged-in user — show accept confirmation
  return (
    <div className="min-h-screen flex items-center justify-center bg-gray-50 p-4">
      <Card className="max-w-md w-full">
        <CardHeader>
          <div className="flex items-center space-x-3">
            <Building2 className="h-7 w-7 text-blue-600" />
            <CardTitle>Accept firm invite</CardTitle>
          </div>
        </CardHeader>
        <CardContent className="space-y-5">
          <div className="rounded-md bg-blue-50 border border-blue-100 p-4">
            <p className="text-sm text-blue-900">
              You're about to join{' '}
              <span className="font-semibold">{preview.firm_name}</span> as an
              administrator.
            </p>
            {preview.invitee_email &&
              user.email &&
              preview.invitee_email.toLowerCase() !== user.email.toLowerCase() && (
                <p className="mt-2 text-xs text-red-700">
                  Warning: this invite was addressed to{' '}
                  <span className="font-medium">{preview.invitee_email}</span>, but
                  you're signed in as{' '}
                  <span className="font-medium">{user.email}</span>. Acceptance may
                  be rejected.
                </p>
              )}
          </div>

          {acceptError && (
            <div className="rounded-md bg-red-50 border border-red-100 p-3 text-sm text-red-800">
              {acceptError}
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2">
            <Button
              className="flex-1"
              onClick={handleAccept}
              disabled={accepting}
            >
              {accepting ? (
                <>
                  <Loader2 className="h-4 w-4 mr-2 animate-spin" />
                  Accepting…
                </>
              ) : (
                <>
                  <CheckCircle2 className="h-4 w-4 mr-2" />
                  Accept invite
                </>
              )}
            </Button>
            <Button
              variant="outline"
              className="flex-1"
              onClick={() => navigate('/dashboard')}
              disabled={accepting}
            >
              Not now
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AcceptFirmInvite;