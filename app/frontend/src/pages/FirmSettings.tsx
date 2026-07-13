import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Loader2,
  Building2,
  ArrowLeft,
  ShieldCheck,
  Users,
  Calendar,
  Save,
} from 'lucide-react';
import { toast } from 'sonner';

interface FirmDetails {
  firm_id: number;
  firm_name: string;
  tier: string;
  per_user_limit: number | null;
  seats: number | null;
  created_at: string | null;
}

/**
 * Settings page for firm admins to view/edit high-level firm details.
 *
 * MVP scope: display tier / per-user limit / seats / created_at as read-only
 * signals, and let the admin rename the firm (wired to PATCH /firm-admin/firm).
 * Tier/seat upgrades are intentionally NOT handled here — those flow through
 * super-admin-driven invites.
 */
export default function FirmSettings() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [firm, setFirm] = useState<FirmDetails | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [firmName, setFirmName] = useState('');
  const [saving, setSaving] = useState(false);

  const fetchFirm = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/firm',
        method: 'GET',
        data: {},
      });
      const data = resp.data as FirmDetails;
      setFirm(data);
      setFirmName(data.firm_name || '');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail ||
        (err instanceof Error ? err.message : 'Failed to load firm details');
      setError(msg);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!authLoading && user) {
      fetchFirm();
    }
  }, [authLoading, user, fetchFirm]);

  const nameChanged = !!firm && firmName.trim() !== firm.firm_name.trim();

  const handleSave = async () => {
    if (!firm) return;
    const trimmed = firmName.trim();
    if (!trimmed) {
      toast.error('Firm name cannot be empty');
      return;
    }
    if (trimmed === firm.firm_name.trim()) return;
    setSaving(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/firm',
        method: 'PATCH',
        data: { firm_name: trimmed },
      });
      const data = resp.data as FirmDetails;
      setFirm(data);
      setFirmName(data.firm_name || '');
      toast.success('Firm details saved', {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to update firm';
      toast.error(msg);
    } finally {
      setSaving(false);
    }
  };

  // ── Loading / error ──────────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  // Format a UTC ISO date into a short calendar date.
  const formatCreated = (iso: string | null) => {
    if (!iso) return '—';
    try {
      const d = new Date(iso);
      if (isNaN(d.getTime())) return '—';
      return d.toLocaleDateString('en-GB', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
      });
    } catch {
      return '—';
    }
  };

  return (
    <div className="min-h-screen bg-light-grey">
      <Header />
      <main className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <button
              type="button"
              onClick={() => navigate('/firm-admin')}
              className="inline-flex items-center gap-1 text-xs font-body text-navy/60 hover:text-gold mb-2"
            >
              <ArrowLeft className="w-3 h-3" />
              Back to Firm Admin Dashboard
            </button>
            <h1 className="text-3xl font-heading font-bold text-navy flex items-center gap-2">
              <Building2 className="w-7 h-7 text-gold" />
              Firm Settings
            </h1>
            <p className="font-body text-gray-500 mt-1">
              Manage your firm's name and view subscription details.
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-gold" />
          </div>
        ) : error ? (
          <div className="bg-white premium-shadow p-12 text-center">
            <p className="font-body text-gray-500 mb-6">{error}</p>
            <Button
              onClick={() => fetchFirm()}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              Retry
            </Button>
          </div>
        ) : firm ? (
          <>
            {/* Firm name card */}
            <div className="bg-white premium-shadow-md p-6 mb-6">
              <h2 className="text-xl font-heading font-bold text-navy mb-1">
                Firm Profile
              </h2>
              <p className="font-body text-sm text-gray-400 mb-6">
                This name appears on compliance reports and team invitations.
              </p>
              <div className="space-y-4 max-w-xl">
                <div>
                  <label className="text-sm font-body font-medium text-navy block mb-1.5">
                    Firm Name
                  </label>
                  <Input
                    value={firmName}
                    onChange={(e) => setFirmName(e.target.value)}
                    placeholder="Firm name"
                    className="border-navy/15 font-body"
                    maxLength={255}
                  />
                </div>
                <div className="flex justify-end">
                  <Button
                    onClick={handleSave}
                    disabled={saving || !nameChanged || !firmName.trim()}
                    className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                  >
                    {saving ? (
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                    ) : (
                      <Save className="w-4 h-4 mr-2" />
                    )}
                    {saving ? 'Saving…' : 'Save Changes'}
                  </Button>
                </div>
              </div>
            </div>

            {/* Subscription & Plan card (read-only) */}
            <div className="bg-white premium-shadow-md p-6">
              <h2 className="text-xl font-heading font-bold text-navy mb-1">
                Subscription
              </h2>
              <p className="font-body text-sm text-gray-400 mb-6">
                Plan and capacity details for your firm. Contact support to
                change your tier.
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="border border-navy/10 p-4 bg-light-grey/40">
                  <div className="flex items-center gap-2 text-xs font-body text-navy/60 mb-1">
                    <ShieldCheck className="w-3.5 h-3.5 text-gold" />
                    Current Tier
                  </div>
                  <div className="text-lg font-heading font-bold text-navy">
                    {firm.tier}
                  </div>
                </div>
                <div className="border border-navy/10 p-4 bg-light-grey/40">
                  <div className="flex items-center gap-2 text-xs font-body text-navy/60 mb-1">
                    <Users className="w-3.5 h-3.5 text-gold" />
                    Per-User Invoice Limit / Month
                  </div>
                  <div className="text-lg font-heading font-bold text-navy">
                    {firm.per_user_limit == null
                      ? 'Unlimited'
                      : firm.per_user_limit.toLocaleString()}
                  </div>
                </div>
                <div className="border border-navy/10 p-4 bg-light-grey/40">
                  <div className="flex items-center gap-2 text-xs font-body text-navy/60 mb-1">
                    <Calendar className="w-3.5 h-3.5 text-gold" />
                    Created
                  </div>
                  <div className="text-lg font-heading font-bold text-navy">
                    {formatCreated(firm.created_at)}
                  </div>
                </div>
              </div>
            </div>
          </>
        ) : null}
      </main>
    </div>
  );
}