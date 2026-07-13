import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '@/components/Header';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Loader2,
  Building2,
  Users,
  FileText,
  TrendingUp,
  Search,
  ChevronDown,
  ChevronUp,
  UserCog,
  UserX,
  RefreshCw,
  ShieldAlert,
  Crown,
  Plus,
  Pencil,
  Copy,
  Receipt,
  Trash2,
} from 'lucide-react';
import { toast } from 'sonner';

// Email of the single platform owner who may see/use User Management.
const PLATFORM_OWNER_EMAIL = 'fslalmulla@gmail.com';

// ── Types ──────────────────────────────────────────────────────────────────
interface PlatformStats {
  total_firms: number;
  total_users: number;
  total_invoices: number;
  platform_avg_compliance: number;
  total_kwd_processed: number;
  // Optional fields that may be returned by the backend. We compute
  // invoices-this-month and MRR locally as fallbacks when missing.
  invoices_this_month?: number;
  active_firms?: number;
  active_users?: number;
}

interface FirmRow {
  id: number;
  firm_name: string;
  total_users: number;
  invoices_this_month: number;
  avg_compliance_score: number;
  subscription_tier: string | null;
  created_at: string | null;
}

interface FirmUserRow {
  user_id: string;
  name: string | null;
  email: string | null;
  role: string | null;
  invoices_this_month: number;
  last_active: string | null;
  is_active: boolean;
}

interface UserManagementRow {
  user_id: string;
  email: string | null;
  name: string | null;
  role: string | null;
  is_super_admin: boolean;
  firm_id: number | null;
  firm_name: string | null;
}

interface FirmInviteRow {
  id: number;
  token: string;
  firm_name: string;
  subscription_tier: string | null;
  seats: number | null;
  invitee_email: string | null;
  created_at: string | null;
  expires_at: string | null;
  accepted_at: string | null;
  firm_id: number | null;
  invite_link: string | null;
  status: 'pending' | 'accepted' | 'expired';
}

interface MonthlyInvoiceRow {
  month: string;
  invoice_count: number;
  total_amount_kwd: number;
}

interface MonthlyInvoiceInvoice {
  id: number;
  invoice_number: string | null;
  vendor_name: string | null;
  invoice_date: string | null;
  due_date: string | null;
  total_amount: number | null;
  currency: string | null;
  payment_status: string | null;
  user_id: string;
}

// ── Component ──────────────────────────────────────────────────────────────
export default function SuperAdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();

  const [isSuperAdmin, setIsSuperAdmin] = useState<boolean | null>(null);
  const [stats, setStats] = useState<PlatformStats | null>(null);
  const [firms, setFirms] = useState<FirmRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');

  // Expanded firm management
  const [expandedFirmId, setExpandedFirmId] = useState<number | null>(null);
  const [firmUsers, setFirmUsers] = useState<FirmUserRow[]>([]);
  const [firmUsersLoading, setFirmUsersLoading] = useState(false);
  const [expandedFirmName, setExpandedFirmName] = useState('');

  // Role change dialog
  const [roleDialogOpen, setRoleDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<FirmUserRow | null>(null);
  const [newRole, setNewRole] = useState('member');

  // Invite Firm dialog
  const [inviteDialogOpen, setInviteDialogOpen] = useState(false);
  const [inviteFirmName, setInviteFirmName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteExpiresDays, setInviteExpiresDays] = useState('14');
  const [inviteSeatsPurchased, setInviteSeatsPurchased] = useState('1');
  const [inviteInvoiceTier, setInviteInvoiceTier] = useState<
    'Starter' | 'Professional' | 'Heavy' | 'Unlimited'
  >('Starter');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);
  const [createdInviteLink, setCreatedInviteLink] = useState<string | null>(null);
  const [linkCopied, setLinkCopied] = useState(false);

  // Firm invites list
  const [firmInvites, setFirmInvites] = useState<FirmInviteRow[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);

  // Edit firm dialog
  const [editFirmOpen, setEditFirmOpen] = useState(false);
  const [editFirmTarget, setEditFirmTarget] = useState<FirmRow | null>(null);
  const [editFirmName, setEditFirmName] = useState('');
  const [editFirmTier, setEditFirmTier] = useState<
    'Starter' | 'Professional' | 'Heavy' | 'Unlimited'
  >('Starter');
  const [editFirmSeats, setEditFirmSeats] = useState('');
  const [editFirmSubmitting, setEditFirmSubmitting] = useState(false);

  // Monthly invoices dialog
  const [invoicesDialogOpen, setInvoicesDialogOpen] = useState(false);
  const [invoicesFirm, setInvoicesFirm] = useState<FirmRow | null>(null);
  const [monthlySummary, setMonthlySummary] = useState<MonthlyInvoiceRow[]>([]);
  const [selectedInvoiceMonth, setSelectedInvoiceMonth] = useState<string>('');
  const [monthInvoices, setMonthInvoices] = useState<MonthlyInvoiceInvoice[]>([]);
  const [invoicesLoading, setInvoicesLoading] = useState(false);

  // ── User Management (platform owner only) ────────────────────────────────
  const isPlatformOwner =
    !!user?.email &&
    user.email.toLowerCase().trim() === PLATFORM_OWNER_EMAIL;
  const [umQuery, setUmQuery] = useState('');
  const [umResults, setUmResults] = useState<UserManagementRow[]>([]);
  const [umLoading, setUmLoading] = useState(false);
  const [umMutatingId, setUmMutatingId] = useState<string | null>(null);

  // ── Setup super admin on first load ──────────────────────────────────────
  const setupSuperAdmin = useCallback(async () => {
    try {
      await client.apiCall.invoke({
        url: '/api/v1/super-admin/setup',
        method: 'POST',
        data: {},
      });
    } catch (err) {
      console.error('Setup super admin error:', err);
    }
  }, []);

  // ── Check super admin status ─────────────────────────────────────────────
  const checkSuperAdmin = useCallback(async () => {
    if (!user) return;
    try {
      await setupSuperAdmin();
      const resp = await client.apiCall.invoke({
        url: '/api/v1/super-admin/check',
        method: 'GET',
        data: {},
      });
      const data = resp.data as { is_super_admin: boolean };
      setIsSuperAdmin(data.is_super_admin);
    } catch {
      setIsSuperAdmin(false);
    }
  }, [user, setupSuperAdmin]);

  // ── Fetch dashboard ──────────────────────────────────────────────────────
  const fetchDashboard = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      const params: Record<string, string> = {};
      if (searchQuery.trim()) params.search = searchQuery.trim();

      const resp = await client.apiCall.invoke({
        url: '/api/v1/super-admin/dashboard',
        method: 'GET',
        data: params,
      });
      const data = resp.data as { stats: PlatformStats; firms: FirmRow[] };
      setStats(data.stats);
      setFirms(data.firms);
    } catch (err) {
      console.error('Super admin dashboard error:', err);
      toast.error('Failed to load platform data');
    } finally {
      setLoading(false);
    }
  }, [user, searchQuery]);

  // ── Fetch firm invites ───────────────────────────────────────────────────
  const fetchFirmInvites = useCallback(async () => {
    try {
      setInvitesLoading(true);
      const resp = await client.apiCall.invoke({
        url: '/api/v1/super-admin/firm-invites',
        method: 'GET',
        data: {},
      });
      const data = resp.data as { invites: FirmInviteRow[] };
      setFirmInvites(data.invites || []);
    } catch (err) {
      console.error('Fetch firm invites error:', err);
    } finally {
      setInvitesLoading(false);
    }
  }, []);

  // ── Fetch firm users ─────────────────────────────────────────────────────
  const fetchFirmUsers = useCallback(
    async (firmId: number) => {
      try {
        setFirmUsersLoading(true);
        const params: Record<string, string> = {};
        if (searchQuery.trim()) params.search = searchQuery.trim();

        const resp = await client.apiCall.invoke({
          url: `/api/v1/super-admin/firms/${firmId}/users`,
          method: 'GET',
          data: params,
        });
        const data = resp.data as {
          firm_id: number;
          firm_name: string;
          users: FirmUserRow[];
        };
        setFirmUsers(data.users);
        setExpandedFirmName(data.firm_name);
      } catch (err) {
        console.error('Fetch firm users error:', err);
        toast.error('Failed to load firm users');
      } finally {
        setFirmUsersLoading(false);
      }
    },
    [searchQuery],
  );

  // ── Toggle firm expand ───────────────────────────────────────────────────
  const toggleFirmExpand = (firm: FirmRow) => {
    if (expandedFirmId === firm.id) {
      setExpandedFirmId(null);
      setFirmUsers([]);
    } else {
      setExpandedFirmId(firm.id);
      setExpandedFirmName(firm.firm_name);
      fetchFirmUsers(firm.id);
    }
  };

  // ── Update user role ─────────────────────────────────────────────────────
  const handleUpdateRole = async () => {
    if (!selectedUser) return;
    try {
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/users/${selectedUser.user_id}/role`,
        method: 'PUT',
        data: { role: newRole },
      });
      toast.success(`Role updated to ${newRole}`);
      setRoleDialogOpen(false);
      if (expandedFirmId) fetchFirmUsers(expandedFirmId);
    } catch (err) {
      console.error('Update role error:', err);
      toast.error('Failed to update role');
    }
  };

  // ── Deactivate user ──────────────────────────────────────────────────────
  const handleDeactivateUser = async (userId: string, userName: string | null) => {
    if (
      !confirm(
        `Are you sure you want to deactivate ${userName || userId}? This will remove their firm association.`,
      )
    ) {
      return;
    }
    try {
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/users/${userId}/deactivate`,
        method: 'PUT',
        data: {},
      });
      toast.success('User deactivated');
      if (expandedFirmId) fetchFirmUsers(expandedFirmId);
      fetchDashboard();
    } catch (err) {
      console.error('Deactivate user error:', err);
      toast.error('Failed to deactivate user');
    }
  };

  // ── Create firm invite ───────────────────────────────────────────────────
  const resetInviteForm = () => {
    setInviteFirmName('');
    setInviteEmail('');
    setInviteExpiresDays('14');
    setInviteSeatsPurchased('1');
    setInviteInvoiceTier('Starter');
    setCreatedInviteLink(null);
    setLinkCopied(false);
  };

  const buildAbsoluteInviteLink = (link: string): string => {
    if (!link) return link;
    if (/^https?:\/\//i.test(link)) return link;
    try {
      return `${window.location.origin}${link.startsWith('/') ? '' : '/'}${link}`;
    } catch {
      return link;
    }
  };

  const handleCreateInvite = async () => {
    const name = inviteFirmName.trim();
    if (!name) {
      toast.error('Firm name is required');
      return;
    }
    const seatsNum = parseInt(inviteSeatsPurchased, 10);
    if (!seatsNum || seatsNum < 1) {
      toast.error('Seats Purchased must be a whole number of 1 or more');
      return;
    }
    if (
      !['Starter', 'Professional', 'Heavy', 'Unlimited'].includes(
        inviteInvoiceTier,
      )
    ) {
      toast.error('Please select an Invoice Tier');
      return;
    }
    try {
      setInviteSubmitting(true);
      const payload: Record<string, unknown> = {
        firm_name: name,
        expires_in_days: parseInt(inviteExpiresDays, 10) || 14,
        seats_purchased: seatsNum,
        invoice_tier: inviteInvoiceTier,
      };
      if (inviteEmail.trim()) payload.invitee_email = inviteEmail.trim();

      const resp = await client.apiCall.invoke({
        url: '/api/v1/super-admin/firm-invites',
        method: 'POST',
        data: payload,
      });
      const data = resp.data as { invite: FirmInviteRow };
      const rawLink = data.invite?.invite_link || '';
      const fullLink = buildAbsoluteInviteLink(rawLink);
      setCreatedInviteLink(fullLink);
      setLinkCopied(false);
      toast.success('Firm invite created');
      fetchFirmInvites();
    } catch (err: unknown) {
      console.error('Create firm invite error:', err);
      const detail =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail;
      toast.error(detail || 'Failed to create invite');
    } finally {
      setInviteSubmitting(false);
    }
  };

  const handleCopyCreatedLink = async () => {
    if (!createdInviteLink) return;
    try {
      await navigator.clipboard.writeText(createdInviteLink);
      setLinkCopied(true);
      toast.success('Invite link copied');
      setTimeout(() => setLinkCopied(false), 2000);
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const handleCopyInviteLink = async (link: string | null) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Invite link copied');
    } catch {
      toast.error('Could not copy to clipboard');
    }
  };

  const handleRevokeInvite = async (invite: FirmInviteRow) => {
    if (!confirm(`Revoke invite for "${invite.firm_name}"?`)) return;
    try {
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/firm-invites/${invite.id}`,
        method: 'DELETE',
        data: {},
      });
      toast.success('Invite revoked');
      fetchFirmInvites();
    } catch (err) {
      console.error('Revoke invite error:', err);
      toast.error('Failed to revoke invite');
    }
  };

  // ── Edit firm ────────────────────────────────────────────────────────────
  const normalizeTierForEdit = (
    tier: string | null | undefined,
  ): 'Starter' | 'Professional' | 'Heavy' | 'Unlimited' => {
    const t = (tier || '').trim().toLowerCase();
    if (t.startsWith('prof')) return 'Professional';
    if (t.startsWith('heav')) return 'Heavy';
    if (t.startsWith('unlim')) return 'Unlimited';
    return 'Starter';
  };

  const openEditFirm = (firm: FirmRow) => {
    setEditFirmTarget(firm);
    setEditFirmName(firm.firm_name);
    setEditFirmTier(normalizeTierForEdit(firm.subscription_tier));
    setEditFirmSeats('');
    setEditFirmOpen(true);
  };

  const handleSaveFirm = async () => {
    if (!editFirmTarget) return;
    const name = editFirmName.trim();
    if (!name) {
      toast.error('Firm name cannot be empty');
      return;
    }
    try {
      setEditFirmSubmitting(true);
      const payload: Record<string, unknown> = {
        firm_name: name,
        invoice_tier: editFirmTier,
      };
      if (editFirmSeats.trim()) {
        const n = parseInt(editFirmSeats, 10);
        if (!Number.isNaN(n) && n >= 1) payload.seats_purchased = n;
      }
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/firms/${editFirmTarget.id}`,
        method: 'PUT',
        data: payload,
      });
      toast.success('Firm updated');
      setEditFirmOpen(false);
      setEditFirmTarget(null);
      fetchDashboard();
    } catch (err) {
      console.error('Update firm error:', err);
      toast.error('Failed to update firm');
    } finally {
      setEditFirmSubmitting(false);
    }
  };

  // ── Monthly invoices ─────────────────────────────────────────────────────
  const openMonthlyInvoices = async (firm: FirmRow) => {
    setInvoicesFirm(firm);
    setInvoicesDialogOpen(true);
    setMonthlySummary([]);
    setMonthInvoices([]);
    setSelectedInvoiceMonth('');
    await loadMonthlyInvoices(firm.id, '');
  };

  const loadMonthlyInvoices = async (firmId: number, month: string) => {
    try {
      setInvoicesLoading(true);
      const params: Record<string, string> = {};
      if (month) params.month = month;
      const resp = await client.apiCall.invoke({
        url: `/api/v1/super-admin/firms/${firmId}/monthly-invoices`,
        method: 'GET',
        data: params,
      });
      const data = resp.data as {
        months: MonthlyInvoiceRow[];
        invoices: MonthlyInvoiceInvoice[];
      };
      setMonthlySummary(data.months || []);
      setMonthInvoices(data.invoices || []);
      if (!month && data.months && data.months.length > 0) {
        setSelectedInvoiceMonth(data.months[0].month);
      } else if (month) {
        setSelectedInvoiceMonth(month);
      }
    } catch (err) {
      console.error('Monthly invoices error:', err);
      toast.error('Failed to load monthly invoices');
    } finally {
      setInvoicesLoading(false);
    }
  };

  const handleSelectInvoiceMonth = (month: string) => {
    if (!invoicesFirm) return;
    setSelectedInvoiceMonth(month);
    loadMonthlyInvoices(invoicesFirm.id, month);
  };

  // ── User Management: search users by email ───────────────────────────────
  const searchUsers = useCallback(async () => {
    if (!isPlatformOwner) return;
    try {
      setUmLoading(true);
      const params: Record<string, string> = {};
      if (umQuery.trim()) params.email = umQuery.trim();
      const resp = await client.apiCall.invoke({
        url: '/api/v1/super-admin/user-management/search',
        method: 'GET',
        data: params,
      });
      const data = resp.data as { users: UserManagementRow[] };
      setUmResults(data.users);
    } catch (err) {
      console.error('User management search error:', err);
      toast.error('Failed to search users');
    } finally {
      setUmLoading(false);
    }
  }, [isPlatformOwner, umQuery]);

  const updateUserRole = async (
    target: UserManagementRow,
    nextRole: 'admin' | 'member',
  ) => {
    if (!isPlatformOwner) return;
    try {
      setUmMutatingId(target.user_id);
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/user-management/${target.user_id}/role`,
        method: 'PUT',
        data: { role: nextRole },
      });
      toast.success(`Role updated to ${nextRole}`);
      setUmResults((prev) =>
        prev.map((r) =>
          r.user_id === target.user_id ? { ...r, role: nextRole } : r,
        ),
      );
    } catch (err) {
      console.error('Update role error:', err);
      toast.error('Failed to update role');
    } finally {
      setUmMutatingId(null);
    }
  };

  const toggleSuperAdminFlag = async (
    target: UserManagementRow,
    next: boolean,
  ) => {
    if (!isPlatformOwner) return;
    try {
      setUmMutatingId(target.user_id);
      await client.apiCall.invoke({
        url: `/api/v1/super-admin/user-management/${target.user_id}/super-admin`,
        method: 'PUT',
        data: { is_super_admin: next },
      });
      toast.success(next ? 'Super admin enabled' : 'Super admin disabled');
      setUmResults((prev) =>
        prev.map((r) =>
          r.user_id === target.user_id ? { ...r, is_super_admin: next } : r,
        ),
      );
    } catch (err: unknown) {
      console.error('Toggle super admin error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to update super admin status';
      toast.error(msg);
    } finally {
      setUmMutatingId(null);
    }
  };

  // ── Effects ──────────────────────────────────────────────────────────────
  useEffect(() => {
    if (user) checkSuperAdmin();
  }, [user, checkSuperAdmin]);

  useEffect(() => {
    if (isPlatformOwner && isSuperAdmin) {
      searchUsers();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isPlatformOwner, isSuperAdmin]);

  useEffect(() => {
    if (!isPlatformOwner) return;
    const timer = setTimeout(() => {
      searchUsers();
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [umQuery]);

  useEffect(() => {
    if (isSuperAdmin || isPlatformOwner) {
      fetchDashboard();
      fetchFirmInvites();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isSuperAdmin, isPlatformOwner]);

  useEffect(() => {
    if (!isSuperAdmin && !isPlatformOwner) return;
    const timer = setTimeout(() => {
      fetchDashboard();
    }, 400);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchQuery]);

  // ── Loading states ───────────────────────────────────────────────────────
  if (authLoading || isSuperAdmin === null) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  const effectiveIsSuperAdmin = isSuperAdmin || isPlatformOwner;

  if (!effectiveIsSuperAdmin) {
    return (
      <div className="min-h-screen bg-light-grey">
        <Header />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="bg-white premium-shadow p-12 text-center">
            <ShieldAlert className="w-12 h-12 mx-auto mb-4 text-red-500" />
            <h2 className="text-2xl font-heading font-bold text-navy mb-2">
              Access Denied
            </h2>
            <p className="font-body text-gray-500 mb-6">
              You do not have super admin privileges.
            </p>
            <Button
              onClick={() => navigate('/dashboard')}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              Back to Dashboard
            </Button>
          </div>
        </main>
      </div>
    );
  }

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-light-grey">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-heading font-bold text-navy">
              Platform Admin
            </h1>
            <p className="font-body text-gray-500 mt-1">
              Super admin — platform-wide management
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              size="sm"
              onClick={() => {
                resetInviteForm();
                setInviteDialogOpen(true);
              }}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              <Plus className="w-4 h-4 mr-2" />
              Add Firm
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fetchDashboard();
                fetchFirmInvites();
                if (expandedFirmId) fetchFirmUsers(expandedFirmId);
              }}
              disabled={loading}
              className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </Button>
            <Button
              size="sm"
              onClick={() => navigate('/firm-admin')}
              className="bg-navy text-white font-body font-semibold hover:bg-navy/90"
            >
              Firm Admin
            </Button>
          </div>
        </div>

        {loading && !stats ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-gold" />
          </div>
        ) : (
          <>
            {/* ── PLATFORM STATS ─────────────────────────────────────── */}
            {(() => {
              // MRR = (active firms × 150) + (total active users × 25)
              // "Active firms" = firms currently listed in the Firms Overview.
              // "Active users" = sum of each firm's total_users (which already
              // counts active members). Falls back to stats.total_users when
              // the firms list is empty for some reason.
              const activeFirms =
                stats?.active_firms ?? firms.length ?? stats?.total_firms ?? 0;
              const activeUsersFromFirms = firms.reduce(
                (acc, f) => acc + (f.total_users || 0),
                0,
              );
              const activeUsers =
                stats?.active_users ??
                (firms.length > 0
                  ? activeUsersFromFirms
                  : stats?.total_users ?? 0);
              const mrr = activeFirms * 150 + activeUsers * 25;

              // Invoices this month = sum of per-firm invoices_this_month
              // (already per-month). Backend field is preferred when present.
              const invoicesThisMonth =
                stats?.invoices_this_month ??
                firms.reduce((acc, f) => acc + (f.invoices_this_month || 0), 0);

              const cards = [
                {
                  label: 'Total Firms',
                  value: stats?.total_firms ?? 0,
                  icon: Building2,
                  color: 'text-navy',
                  subtitle: '',
                },
                {
                  label: 'Total Users',
                  value: stats?.total_users ?? 0,
                  icon: Users,
                  color: 'text-navy',
                  subtitle: '',
                },
                {
                  label: 'Invoices This Month',
                  value: invoicesThisMonth,
                  icon: FileText,
                  color: 'text-gold',
                  subtitle: '',
                },
                {
                  label: 'MRR',
                  value: `KWD ${mrr.toLocaleString('en-US')}`,
                  icon: TrendingUp,
                  color: 'text-gold',
                  subtitle: 'Monthly recurring revenue',
                },
              ];

              return (
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
                  {cards.map((card) => (
                    <div
                      key={card.label}
                      className="bg-white p-5 premium-shadow-md"
                    >
                      <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-navy/5 flex items-center justify-center">
                          <card.icon className={`w-5 h-5 ${card.color}`} />
                        </div>
                      </div>
                      <div className="text-xs font-body text-gray-500 uppercase tracking-wide">
                        {card.label}
                      </div>
                      <div className="text-xl font-heading font-bold text-navy mt-1">
                        {card.value}
                      </div>
                      {card.subtitle && (
                        <div className="text-[11px] font-body text-gray-400 mt-1">
                          {card.subtitle}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              );
            })()}

            {/* ── FIRM INVITES ──────────────────────────────────────── */}
            <div className="bg-white premium-shadow-md mb-8">
              <div className="p-6 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
                <h2 className="text-xl font-heading font-bold text-navy flex items-center gap-2">
                  <Plus className="w-5 h-5 text-gold" />
                  Firm Invites
                  <span className="text-sm font-body font-normal text-gray-400 ml-2">
                    ({firmInvites.length})
                  </span>
                </h2>
                <Button
                  size="sm"
                  onClick={() => {
                    resetInviteForm();
                    setInviteDialogOpen(true);
                  }}
                  className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                >
                  <Plus className="w-4 h-4 mr-2" />
                  Add Firm
                </Button>
              </div>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-navy">
                      <TableHead className="font-body font-semibold text-white">
                        Firm Name
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white">
                        Invitee Email
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white">
                        Tier
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        Status
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white">
                        Expires
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {invitesLoading ? (
                      <TableRow>
                        <TableCell colSpan={6} className="text-center py-8">
                          <Loader2 className="w-5 h-5 animate-spin text-gold mx-auto" />
                        </TableCell>
                      </TableRow>
                    ) : firmInvites.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-10 font-body text-gray-400"
                        >
                          No invites yet. Click "Add Firm" to create one.
                        </TableCell>
                      </TableRow>
                    ) : (
                      firmInvites.map((inv, idx) => (
                        <TableRow
                          key={inv.id}
                          className={`${idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'} hover:bg-gold/5 transition-colors`}
                        >
                          <TableCell className="font-body font-medium text-navy">
                            {inv.firm_name}
                          </TableCell>
                          <TableCell className="font-body text-navy/70 text-sm">
                            {inv.invitee_email || '—'}
                          </TableCell>
                          <TableCell>
                            <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold bg-gold/15 text-gold border border-gold/30">
                              Standard
                            </span>
                          </TableCell>
                          <TableCell className="text-center">
                            <span
                              className={`inline-flex items-center px-2 py-0.5 text-xs font-body font-bold border ${
                                inv.status === 'accepted'
                                  ? 'bg-green-50 text-green-700 border-green-200'
                                  : inv.status === 'expired'
                                    ? 'bg-red-50 text-red-700 border-red-200'
                                    : 'bg-yellow-50 text-yellow-700 border-yellow-200'
                              }`}
                            >
                              {inv.status}
                            </span>
                          </TableCell>
                          <TableCell className="font-mono text-sm text-navy/70">
                            {inv.expires_at
                              ? inv.expires_at.slice(0, 10)
                              : '—'}
                          </TableCell>
                          <TableCell className="text-center">
                            <div className="flex items-center justify-center gap-2">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() =>
                                  handleCopyInviteLink(inv.invite_link)
                                }
                                disabled={!inv.invite_link}
                                className="border-navy/20 text-navy font-body text-xs hover:bg-navy/5"
                              >
                                <Copy className="w-3 h-3 mr-1" />
                                Copy Link
                              </Button>
                              {inv.status === 'pending' && (
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => handleRevokeInvite(inv)}
                                  className="border-red-200 text-red-600 font-body text-xs hover:bg-red-50"
                                >
                                  <Trash2 className="w-3 h-3 mr-1" />
                                  Revoke
                                </Button>
                              )}
                            </div>
                          </TableCell>
                        </TableRow>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* ── SEARCH BAR ────────────────────────────────────────── */}
            <div className="bg-white premium-shadow-md p-4 mb-6">
              <div className="relative">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                <Input
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search firms by name or users by email..."
                  className="pl-10 border-navy/15 font-body"
                />
              </div>
            </div>

            {/* ── FIRMS TABLE (compliance column removed) ─────────── */}
            <div className="bg-white premium-shadow-md mb-8">
              <div className="p-6 border-b border-gray-100">
                <h2 className="text-xl font-heading font-bold text-navy flex items-center gap-2">
                  <Building2 className="w-5 h-5 text-gold" />
                  Firms Overview
                  <span className="text-sm font-body font-normal text-gray-400 ml-2">
                    ({firms.length} firms)
                  </span>
                </h2>
              </div>

              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-navy">
                      <TableHead className="font-body font-semibold text-white">
                        Firm Name
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        Users
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        Invoices (Month)
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white">
                        Tier
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        MRR (KWD)
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white">
                        Created
                      </TableHead>
                      <TableHead className="font-body font-semibold text-white text-center">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {firms.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={7}
                          className="text-center py-12 font-body text-gray-400"
                        >
                          No firms found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      firms.map((firm, idx) => (
                        <>
                          <TableRow
                            key={firm.id}
                            className={`${idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'} hover:bg-gold/5 transition-colors`}
                          >
                            <TableCell className="font-body font-medium text-navy">
                              {firm.firm_name}
                            </TableCell>
                            <TableCell className="font-mono text-navy text-center">
                              {firm.total_users}
                            </TableCell>
                            <TableCell className="font-mono text-navy text-center">
                              {firm.invoices_this_month}
                            </TableCell>
                            <TableCell>
                              <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold bg-gold/15 text-gold border border-gold/30">
                                Standard
                              </span>
                            </TableCell>
                            <TableCell className="font-mono text-navy text-center">
                              {150 + (firm.total_users || 0) * 25}
                            </TableCell>
                            <TableCell className="font-mono text-sm text-navy/70">
                              {firm.created_at || '—'}
                            </TableCell>
                            <TableCell className="text-center">
                              <div className="flex items-center justify-center gap-2 flex-wrap">
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => openEditFirm(firm)}
                                  className="border-navy/20 text-navy font-body text-xs hover:bg-navy/5"
                                >
                                  <Pencil className="w-3 h-3 mr-1" />
                                  Edit
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => toggleFirmExpand(firm)}
                                  className="border-navy/20 text-navy font-body text-xs hover:bg-navy/5"
                                >
                                  {expandedFirmId === firm.id ? (
                                    <>
                                      <ChevronUp className="w-3 h-3 mr-1" />
                                      Close
                                    </>
                                  ) : (
                                    <>
                                      <ChevronDown className="w-3 h-3 mr-1" />
                                      Manage
                                    </>
                                  )}
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>

                          {expandedFirmId === firm.id && (
                            <TableRow key={`${firm.id}-users`}>
                              <TableCell colSpan={7} className="p-0">
                                <div className="bg-navy/[0.02] border-t border-b border-navy/10 p-6">
                                  <h3 className="text-lg font-heading font-bold text-navy mb-4 flex items-center gap-2">
                                    <Users className="w-4 h-4 text-gold" />
                                    {expandedFirmName} — Team Members
                                  </h3>

                                  {firmUsersLoading ? (
                                    <div className="flex items-center justify-center py-8">
                                      <Loader2 className="w-6 h-6 animate-spin text-gold" />
                                    </div>
                                  ) : firmUsers.length === 0 ? (
                                    <p className="font-body text-gray-400 text-center py-6">
                                      No users in this firm.
                                    </p>
                                  ) : (
                                    <div className="overflow-x-auto">
                                      <Table>
                                        <TableHeader>
                                          <TableRow className="bg-navy/10">
                                            <TableHead className="font-body font-semibold text-navy">
                                              Name
                                            </TableHead>
                                            <TableHead className="font-body font-semibold text-navy">
                                              Email
                                            </TableHead>
                                            <TableHead className="font-body font-semibold text-navy text-center">
                                              Role
                                            </TableHead>
                                            <TableHead className="font-body font-semibold text-navy text-center">
                                              Invoices (Month)
                                            </TableHead>
                                            <TableHead className="font-body font-semibold text-navy">
                                              Last Active
                                            </TableHead>
                                            <TableHead className="font-body font-semibold text-navy text-center">
                                              Actions
                                            </TableHead>
                                          </TableRow>
                                        </TableHeader>
                                        <TableBody>
                                          {firmUsers.map((fu) => (
                                            <TableRow
                                              key={fu.user_id}
                                              className="bg-white hover:bg-gold/5 transition-colors"
                                            >
                                              <TableCell className="font-body font-medium text-navy">
                                                {fu.name || '—'}
                                              </TableCell>
                                              <TableCell className="font-body text-navy/70 text-sm">
                                                {fu.email || '—'}
                                              </TableCell>
                                              <TableCell className="text-center">
                                                <span
                                                  className={`inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold border ${
                                                    fu.role === 'admin'
                                                      ? 'bg-gold/15 text-gold border-gold/30'
                                                      : 'bg-navy/5 text-navy border-navy/15'
                                                  }`}
                                                >
                                                  {fu.role || 'member'}
                                                </span>
                                              </TableCell>
                                              <TableCell className="font-mono text-navy text-center">
                                                {fu.invoices_this_month}
                                              </TableCell>
                                              <TableCell className="font-mono text-sm text-navy/70">
                                                {fu.last_active || '—'}
                                              </TableCell>
                                              <TableCell className="text-center">
                                                <div className="flex items-center justify-center gap-2">
                                                  <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() => {
                                                      setSelectedUser(fu);
                                                      setNewRole(
                                                        fu.role === 'admin'
                                                          ? 'member'
                                                          : 'admin',
                                                      );
                                                      setRoleDialogOpen(true);
                                                    }}
                                                    className="border-navy/20 text-navy font-body text-xs hover:bg-navy/5"
                                                  >
                                                    <UserCog className="w-3 h-3 mr-1" />
                                                    Role
                                                  </Button>
                                                  <Button
                                                    variant="outline"
                                                    size="sm"
                                                    onClick={() =>
                                                      handleDeactivateUser(
                                                        fu.user_id,
                                                        fu.name,
                                                      )
                                                    }
                                                    className="border-red-200 text-red-600 font-body text-xs hover:bg-red-50"
                                                  >
                                                    <UserX className="w-3 h-3 mr-1" />
                                                    Deactivate
                                                  </Button>
                                                </div>
                                              </TableCell>
                                            </TableRow>
                                          ))}
                                        </TableBody>
                                      </Table>
                                    </div>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </>
                      ))
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>

            {/* ── USER MANAGEMENT (PLATFORM OWNER ONLY) ─────────────── */}
            {isPlatformOwner && (
              <div className="bg-white premium-shadow-md mb-8">
                <div className="p-6 border-b border-gray-100">
                  <h2 className="text-xl font-heading font-bold text-navy flex items-center gap-2">
                    <Crown className="w-5 h-5 text-gold" />
                    User Management
                    <span className="inline-flex items-center px-2 py-0.5 text-[10px] font-body font-bold bg-gold/15 text-gold border border-gold/30 uppercase tracking-wide ml-2">
                      Platform Owner
                    </span>
                  </h2>
                  <p className="text-sm font-body text-gray-500 mt-1">
                    Search any user by email and change their role or super-admin status.
                  </p>
                </div>

                <div className="p-6 border-b border-gray-100">
                  <div className="relative">
                    <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-gray-400" />
                    <Input
                      value={umQuery}
                      onChange={(e) => setUmQuery(e.target.value)}
                      placeholder="Search users by email..."
                      className="pl-10 border-navy/15 font-body"
                    />
                  </div>
                </div>

                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-navy">
                        <TableHead className="font-body font-semibold text-white">
                          Email
                        </TableHead>
                        <TableHead className="font-body font-semibold text-white">
                          Name
                        </TableHead>
                        <TableHead className="font-body font-semibold text-white">
                          Firm
                        </TableHead>
                        <TableHead className="font-body font-semibold text-white text-center">
                          Role
                        </TableHead>
                        <TableHead className="font-body font-semibold text-white text-center">
                          Super Admin
                        </TableHead>
                        <TableHead className="font-body font-semibold text-white text-center">
                          Actions
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {umLoading ? (
                        <TableRow>
                          <TableCell colSpan={6} className="text-center py-10">
                            <Loader2 className="w-6 h-6 animate-spin text-gold mx-auto" />
                          </TableCell>
                        </TableRow>
                      ) : (() => {
                        // Deduplicate platform owner rows: keep only the row
                        // where the owner is attached to a firm. Drop the
                        // orphan row with Firm "—" if the firm row exists.
                        const ownerHasFirmRow = umResults.some(
                          (u) =>
                            u.email?.toLowerCase().trim() ===
                              PLATFORM_OWNER_EMAIL &&
                            (u.firm_id != null || !!u.firm_name),
                        );
                        const filtered = umResults.filter((u) => {
                          const isOwnerEmail =
                            u.email?.toLowerCase().trim() ===
                            PLATFORM_OWNER_EMAIL;
                          if (!isOwnerEmail) return true;
                          if (
                            ownerHasFirmRow &&
                            u.firm_id == null &&
                            !u.firm_name
                          ) {
                            return false;
                          }
                          return true;
                        });

                        if (filtered.length === 0) {
                          return (
                            <TableRow>
                              <TableCell
                                colSpan={6}
                                className="text-center py-12 font-body text-gray-400"
                              >
                                No users found.
                              </TableCell>
                            </TableRow>
                          );
                        }

                        return filtered.map((u, idx) => {
                          const isMutating = umMutatingId === u.user_id;
                          const currentRole =
                            u.role === 'admin' ? 'admin' : 'member';
                          const nextRole: 'admin' | 'member' =
                            currentRole === 'admin' ? 'member' : 'admin';
                          const isSelf =
                            u.email?.toLowerCase().trim() ===
                            PLATFORM_OWNER_EMAIL;
                          const selfTooltip = 'Cannot modify your own account.';
                          return (
                            <TableRow
                              key={u.user_id}
                              className={`${idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'} hover:bg-gold/5 transition-colors`}
                            >
                              <TableCell className="font-body text-navy text-sm">
                                {u.email || '—'}
                              </TableCell>
                              <TableCell className="font-body font-medium text-navy">
                                {u.name || '—'}
                              </TableCell>
                              <TableCell className="font-body text-navy/70 text-sm">
                                {u.firm_name || '—'}
                              </TableCell>
                              <TableCell className="text-center">
                                <span
                                  className={`inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold border ${
                                    currentRole === 'admin'
                                      ? 'bg-gold/15 text-gold border-gold/30'
                                      : 'bg-navy/5 text-navy border-navy/15'
                                  }`}
                                >
                                  {currentRole}
                                </span>
                              </TableCell>
                              <TableCell className="text-center">
                                {u.is_super_admin ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 text-xs font-body font-semibold bg-gold/15 text-gold border border-gold/30">
                                    <Crown className="w-3 h-3" />
                                    Yes
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold bg-navy/5 text-navy border border-navy/15">
                                    No
                                  </span>
                                )}
                              </TableCell>
                              <TableCell className="text-center">
                                <div className="flex items-center justify-center gap-2">
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={isMutating || isSelf}
                                    title={isSelf ? selfTooltip : undefined}
                                    onClick={() =>
                                      !isSelf && updateUserRole(u, nextRole)
                                    }
                                    className={`border-navy/20 text-navy font-body text-xs hover:bg-navy/5 ${
                                      isSelf ? 'opacity-50 cursor-not-allowed' : ''
                                    }`}
                                  >
                                    <UserCog className="w-3 h-3 mr-1" />
                                    Make {nextRole}
                                  </Button>
                                  <Button
                                    variant="outline"
                                    size="sm"
                                    disabled={isMutating || isSelf}
                                    title={isSelf ? selfTooltip : undefined}
                                    onClick={() =>
                                      !isSelf &&
                                      toggleSuperAdminFlag(u, !u.is_super_admin)
                                    }
                                    className={`font-body text-xs ${
                                      u.is_super_admin
                                        ? 'border-red-200 text-red-600 hover:bg-red-50'
                                        : 'border-gold/40 text-gold hover:bg-gold/5'
                                    } ${
                                      isSelf ? 'opacity-50 cursor-not-allowed' : ''
                                    }`}
                                  >
                                    <Crown className="w-3 h-3 mr-1" />
                                    {u.is_super_admin ? 'Revoke SA' : 'Grant SA'}
                                  </Button>
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        });
                      })()}
                    </TableBody>
                  </Table>
                </div>

                <div className="px-6 py-3 border-t border-gray-100">
                  <p className="text-xs font-body text-gray-400">
                    Only visible to the platform owner ({PLATFORM_OWNER_EMAIL}).
                    All changes are audit-logged server-side.
                  </p>
                </div>
              </div>
            )}
          </>
        )}
      </main>

      {/* ── Role Change Dialog ──────────────────────────────────────── */}
      <Dialog open={roleDialogOpen} onOpenChange={setRoleDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl">
              Change User Role
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <p className="text-sm font-body text-gray-600 mb-1">User</p>
              <p className="font-body font-medium text-navy">
                {selectedUser?.name || selectedUser?.email || '—'}
              </p>
            </div>
            <div>
              <p className="text-sm font-body text-gray-600 mb-1.5">New Role</p>
              <Select value={newRole} onValueChange={setNewRole}>
                <SelectTrigger className="border-navy/15 font-body">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="admin">Admin</SelectItem>
                  <SelectItem value="member">Member</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRoleDialogOpen(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleUpdateRole}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              Update Role
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Add Firm Invite Dialog ─────────────────────────────────── */}
      <Dialog
        open={inviteDialogOpen}
        onOpenChange={(open) => {
          setInviteDialogOpen(open);
          if (!open) {
            resetInviteForm();
          }
        }}
      >
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl">
              Add Firm — Create Invite
            </DialogTitle>
            <DialogDescription className="font-body text-gray-500">
              Generate a shareable invite link for a new firm. Send the link to
              the firm owner so they can accept and set up their account.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="font-body text-navy text-sm">
                Firm Name <span className="text-red-500">*</span>
              </Label>
              <Input
                value={inviteFirmName}
                onChange={(e) => setInviteFirmName(e.target.value)}
                placeholder="e.g. Acme Accounting LLC"
                className="border-navy/15 font-body mt-1.5"
                disabled={!!createdInviteLink}
              />
            </div>
            <div>
              <Label className="font-body text-navy text-sm">
                Invitee Email (optional)
              </Label>
              <Input
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="admin@acme.com"
                className="border-navy/15 font-body mt-1.5"
                disabled={!!createdInviteLink}
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="font-body text-navy text-sm">
                  Seats Purchased <span className="text-red-500">*</span>
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={inviteSeatsPurchased}
                  onChange={(e) => setInviteSeatsPurchased(e.target.value)}
                  placeholder="e.g. 5"
                  className="border-navy/15 font-body mt-1.5"
                  disabled={!!createdInviteLink}
                />
                <p className="text-[11px] font-body text-gray-400 mt-1">
                  Maximum number of team members the firm can have.
                </p>
              </div>
              <div>
                <Label className="font-body text-navy text-sm">
                  Invoice Tier <span className="text-red-500">*</span>
                </Label>
                <Select
                  value={inviteInvoiceTier}
                  onValueChange={(v) =>
                    setInviteInvoiceTier(
                      v as
                        | 'Starter'
                        | 'Professional'
                        | 'Heavy'
                        | 'Unlimited',
                    )
                  }
                  disabled={!!createdInviteLink}
                >
                  <SelectTrigger className="border-navy/15 font-body mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Starter">
                      Starter — 500 invoices/mo
                    </SelectItem>
                    <SelectItem value="Professional">
                      Professional — 800 invoices/mo
                    </SelectItem>
                    <SelectItem value="Heavy">
                      Heavy — 2000 invoices/mo
                    </SelectItem>
                    <SelectItem value="Unlimited">
                      Unlimited — No cap
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div>
              <Label className="font-body text-navy text-sm">
                Expires In (days)
              </Label>
              <Input
                type="number"
                value={inviteExpiresDays}
                onChange={(e) => setInviteExpiresDays(e.target.value)}
                className="border-navy/15 font-body mt-1.5"
                disabled={!!createdInviteLink}
              />
            </div>

            {createdInviteLink && (
              <div className="border border-gold/30 bg-gold/5 p-4">
                <Label className="font-body text-navy text-sm font-semibold">
                  Invite Link (share this with the firm)
                </Label>
                <div className="flex items-center gap-2 mt-2">
                  <Input
                    readOnly
                    value={createdInviteLink}
                    onFocus={(e) => e.currentTarget.select()}
                    className="border-navy/15 font-mono text-xs text-navy bg-white"
                  />
                  <Button
                    type="button"
                    onClick={handleCopyCreatedLink}
                    className="bg-navy text-white font-body font-semibold hover:bg-navy/90 whitespace-nowrap"
                  >
                    <Copy className="w-4 h-4 mr-1.5" />
                    {linkCopied ? 'Copied!' : 'Copy Link'}
                  </Button>
                </div>
                <p className="text-xs font-body text-gray-500 mt-2">
                  The link has also been added to the Firm Invites table below.
                </p>
              </div>
            )}
          </div>
          <DialogFooter>
            {createdInviteLink ? (
              <>
                <Button
                  variant="outline"
                  onClick={() => {
                    resetInviteForm();
                  }}
                  className="border-navy/20 text-navy font-body font-semibold"
                >
                  Create Another
                </Button>
                <Button
                  onClick={() => setInviteDialogOpen(false)}
                  className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                >
                  Done
                </Button>
              </>
            ) : (
              <>
                <Button
                  variant="outline"
                  onClick={() => setInviteDialogOpen(false)}
                  disabled={inviteSubmitting}
                  className="border-navy/20 text-navy font-body font-semibold"
                >
                  Cancel
                </Button>
                <Button
                  onClick={handleCreateInvite}
                  disabled={inviteSubmitting}
                  className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                >
                  {inviteSubmitting ? (
                    <>
                      <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                      Creating...
                    </>
                  ) : (
                    <>
                      <Plus className="w-4 h-4 mr-2" />
                      Create Invite
                    </>
                  )}
                </Button>
              </>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Edit Firm Dialog ────────────────────────────────────────── */}
      <Dialog open={editFirmOpen} onOpenChange={setEditFirmOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl">
              Edit Firm
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <Label className="font-body text-navy text-sm">Firm Name</Label>
              <Input
                value={editFirmName}
                onChange={(e) => setEditFirmName(e.target.value)}
                className="border-navy/15 font-body mt-1.5"
              />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label className="font-body text-navy text-sm">
                  Invoice Tier
                </Label>
                <Select
                  value={editFirmTier}
                  onValueChange={(v) =>
                    setEditFirmTier(
                      v as
                        | 'Starter'
                        | 'Professional'
                        | 'Heavy'
                        | 'Unlimited',
                    )
                  }
                >
                  <SelectTrigger className="border-navy/15 font-body mt-1.5">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="Starter">
                      Starter — 500/mo
                    </SelectItem>
                    <SelectItem value="Professional">
                      Professional — 800/mo
                    </SelectItem>
                    <SelectItem value="Heavy">Heavy — 2000/mo</SelectItem>
                    <SelectItem value="Unlimited">Unlimited</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label className="font-body text-navy text-sm">
                  Seats Purchased (optional)
                </Label>
                <Input
                  type="number"
                  min={1}
                  value={editFirmSeats}
                  onChange={(e) => setEditFirmSeats(e.target.value)}
                  placeholder="Leave blank to keep"
                  className="border-navy/15 font-body mt-1.5"
                />
              </div>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditFirmOpen(false)}
              disabled={editFirmSubmitting}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveFirm}
              disabled={editFirmSubmitting}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              {editFirmSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : (
                'Save Changes'
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* ── Monthly Invoices Dialog ──────────────────────────────────── */}
      <Dialog open={invoicesDialogOpen} onOpenChange={setInvoicesDialogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <Receipt className="w-5 h-5 text-gold" />
              Monthly Invoices — {invoicesFirm?.firm_name || ''}
            </DialogTitle>
            <DialogDescription className="font-body text-gray-500">
              Monthly invoice breakdown for this firm. Select a month to view
              its invoices.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-6 py-2">
            {invoicesLoading && monthlySummary.length === 0 ? (
              <div className="flex items-center justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-gold" />
              </div>
            ) : monthlySummary.length === 0 ? (
              <p className="font-body text-gray-400 text-center py-10">
                No invoices found for this firm.
              </p>
            ) : (
              <>
                <div>
                  <h3 className="font-heading font-bold text-navy mb-3 text-sm uppercase tracking-wide">
                    Monthly Summary
                  </h3>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-navy/5">
                          <TableHead className="font-body font-semibold text-navy">
                            Month
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-center">
                            Invoices
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-right">
                            Total (KWD)
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-center">
                            View
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {monthlySummary.map((m) => (
                          <TableRow
                            key={m.month}
                            className={
                              m.month === selectedInvoiceMonth
                                ? 'bg-gold/10'
                                : 'bg-white'
                            }
                          >
                            <TableCell className="font-mono text-navy">
                              {m.month}
                            </TableCell>
                            <TableCell className="font-mono text-navy text-center">
                              {m.invoice_count}
                            </TableCell>
                            <TableCell className="font-mono text-navy text-right">
                              {m.total_amount_kwd.toLocaleString('en-US', {
                                minimumFractionDigits: 3,
                                maximumFractionDigits: 3,
                              })}
                            </TableCell>
                            <TableCell className="text-center">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => handleSelectInvoiceMonth(m.month)}
                                className="border-navy/20 text-navy font-body text-xs hover:bg-navy/5"
                              >
                                View
                              </Button>
                            </TableCell>
                          </TableRow>
                        ))}
                      </TableBody>
                    </Table>
                  </div>
                </div>

                {selectedInvoiceMonth && (
                  <div>
                    <h3 className="font-heading font-bold text-navy mb-3 text-sm uppercase tracking-wide">
                      Invoices — {selectedInvoiceMonth}
                    </h3>
                    {invoicesLoading ? (
                      <div className="flex items-center justify-center py-6">
                        <Loader2 className="w-5 h-5 animate-spin text-gold" />
                      </div>
                    ) : monthInvoices.length === 0 ? (
                      <p className="font-body text-gray-400 text-center py-6">
                        No invoices in {selectedInvoiceMonth}.
                      </p>
                    ) : (
                      <div className="overflow-x-auto">
                        <Table>
                          <TableHeader>
                            <TableRow className="bg-navy">
                              <TableHead className="font-body font-semibold text-white">
                                Invoice #
                              </TableHead>
                              <TableHead className="font-body font-semibold text-white">
                                Vendor
                              </TableHead>
                              <TableHead className="font-body font-semibold text-white">
                                Date
                              </TableHead>
                              <TableHead className="font-body font-semibold text-white text-right">
                                Amount
                              </TableHead>
                              <TableHead className="font-body font-semibold text-white text-center">
                                Status
                              </TableHead>
                            </TableRow>
                          </TableHeader>
                          <TableBody>
                            {monthInvoices.map((inv, idx) => (
                              <TableRow
                                key={inv.id}
                                className={
                                  idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'
                                }
                              >
                                <TableCell className="font-mono text-navy text-sm">
                                  {inv.invoice_number || '—'}
                                </TableCell>
                                <TableCell className="font-body text-navy text-sm">
                                  {inv.vendor_name || '—'}
                                </TableCell>
                                <TableCell className="font-mono text-navy/70 text-sm">
                                  {inv.invoice_date || '—'}
                                </TableCell>
                                <TableCell className="font-mono text-navy text-right text-sm">
                                  {inv.total_amount != null
                                    ? `${(inv.currency || 'KWD')} ${inv.total_amount.toLocaleString(
                                        'en-US',
                                        {
                                          minimumFractionDigits: 3,
                                          maximumFractionDigits: 3,
                                        },
                                      )}`
                                    : '—'}
                                </TableCell>
                                <TableCell className="text-center">
                                  <span className="inline-flex items-center px-2 py-0.5 text-xs font-body font-semibold bg-navy/5 text-navy border border-navy/15">
                                    {inv.payment_status || 'unknown'}
                                  </span>
                                </TableCell>
                              </TableRow>
                            ))}
                          </TableBody>
                        </Table>
                      </div>
                    )}
                  </div>
                )}
              </>
            )}
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setInvoicesDialogOpen(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}