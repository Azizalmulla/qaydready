import { useState, useEffect, useCallback } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import Header from '@/components/Header';
import { useAuth } from '@/contexts/AuthContext';
import { client } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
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
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  Loader2,
  FileText,
  Users,
  ShieldAlert,
  UserPlus,
  BarChart3,
  RefreshCw,
  Mail,
  FileDown,
  Copy,
  X,
  Clock,
  CheckCircle2,
  UserCheck,
  TrendingUp,
  Pencil,
  Trash2,
  AlertTriangle,
  ShieldCheck,
  ChevronDown,
  Settings,
} from 'lucide-react';
import FirmOnboardingDialog from '@/components/FirmOnboardingDialog';
import { toast } from 'sonner';
import {
  generateComplianceReportPDF,
  generateMemberComplianceReportPDF,
  generateTeamPerformanceReportPDF,
  type ComplianceReportData,
  type MemberComplianceReportData,
  type TeamPerformanceReportData,
} from '@/lib/complianceReport';
import {
  generateXbrlReadinessReportPDF,
  type XbrlReadinessReportData,
} from '@/lib/xbrlReadinessReport';
import {
  BarChart,
  Bar,
  Cell,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';

// ── Chart period toggle ────────────────────────────────────────────────────
type ChartPeriod = 'daily' | 'weekly' | 'monthly';

/** Friendly label used inside the "no data" empty state for each period. */
const EMPTY_STATE_COPY: Record<ChartPeriod, string> = {
  daily: 'No invoice activity today yet.',
  weekly: 'No invoice activity this week yet.',
  monthly: 'No invoice activity this month yet.',
};

const EMPTY_STATE_MOCI: Record<ChartPeriod, string> = {
  daily: 'No MOCI-scored invoices today yet.',
  weekly: 'No MOCI-scored invoices this week yet.',
  monthly: 'No MOCI-scored invoices this month yet.',
};

const PERIOD_SUBTITLE: Record<ChartPeriod, string> = {
  daily: 'Invoices processed per team member today',
  weekly: 'Invoices processed per team member this week',
  monthly: 'Invoices processed per team member this month',
};

const MOCI_SUBTITLE: Record<ChartPeriod, string> = {
  daily: 'Average MOCI score per team member today (0–10 scale)',
  weekly: 'Average MOCI score per team member this week (0–10 scale)',
  monthly: 'Average MOCI score per team member this month (0–10 scale)',
};

// ── Types ──────────────────────────────────────────────────────────────────
interface FirmOverview {
  total_invoices_this_month: number;
  active_users_this_month: number;
  avg_invoices_per_user: number;
  avg_moci_this_month: number | null;
  /** Share of this month's scored invoices that are XBRL-ready (0-100). */
  xbrl_readiness_this_month: number | null;
}

interface UserActivity {
  user_id: string;
  user_name: string;
  user_email: string;
  invoice_count: number;
}

interface TeamMember {
  user_id: string;
  name: string | null;
  email: string | null;
  role: string | null;
  invoice_count_this_month: number;
  avg_moci_this_month: number | null;
  last_active: string | null;
  last_login_at: string | null;
}

interface FirmDashboardData {
  overview: FirmOverview;
  user_activity: UserActivity[];
  team_members: TeamMember[];
  tier: string;
  per_user_limit: number | null;
}

interface MonthlyInvoicePoint {
  month: string; // "YYYY-MM"
  label: string; // "Feb"
  count: number;
}

interface TeamPerformanceRow {
  user_id: string;
  name: string;
  invoice_count: number;
  monthly: MonthlyInvoicePoint[];
}

interface MemberInvoiceLogRow {
  id: number;
  vendor_name: string | null;
  invoice_number: string | null;
  invoice_date: string | null;
  total_amount: number | null;
  status: string;
  client_id: number | null;
  client_name: string | null;
  compliance_score: number | null;
  confidence_score: number | null;
}

// Placeholder id used to group invoices that are not yet attached to a
// specific Client File. A negative number avoids any collision with real
// client_file rows (which use positive auto-increment ids).
const UNASSIGNED_CLIENT_ID = -1;
const UNASSIGNED_CLIENT_NAME = 'Unassigned Invoices';

// ── Helpers ────────────────────────────────────────────────────────────────
/**
 * Format a UTC ISO timestamp into Arabia Standard Time (AST, UTC+3).
 */
const formatAST = (iso: string | null | undefined): string => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
      timeZone: 'Asia/Riyadh',
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
  } catch {
    return '—';
  }
};

// Chart colors — brand navy + gold, plus a mid neutral for the middle month.
const MONTH_BAR_COLORS = ['#C9A84C', '#6B7A99', '#1B2A4A'];

// Statuses treated as "canceled" — excluded from per-member invoice log.
const CANCELED_STATUSES = new Set(['canceled', 'cancelled']);

// ── Component ──────────────────────────────────────────────────────────────
export default function FirmAdminDashboard() {
  const { user, loading: authLoading } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [dashboardData, setDashboardData] = useState<FirmDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Invite dialog
  const [showInviteDialog, setShowInviteDialog] = useState(false);
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteSubmitting, setInviteSubmitting] = useState(false);

  // Pending team invites list
  interface TeamInvite {
    id: number;
    token: string;
    invitee_email: string | null;
    invitee_name?: string | null;
    created_at: string | null;
    expires_at: string | null;
    accepted_at: string | null;
    invite_link: string | null;
    status: 'pending' | 'accepted' | 'expired';
  }
  const [teamInvites, setTeamInvites] = useState<TeamInvite[]>([]);
  const [invitesLoading, setInvitesLoading] = useState(false);

  // Team Performance — period-based chart (daily / weekly / monthly)
  const [perfData, setPerfData] = useState<TeamPerformanceRow[]>([]);
  const [perfLoading, setPerfLoading] = useState(false);
  const [perfPeriod, setPerfPeriod] = useState<ChartPeriod>('monthly');

  // MOCI compliance by member — period-based chart
  interface MociMemberRow {
    user_id: string;
    name: string;
    avg_moci: number | null;
    invoices_count: number;
  }
  const [mociData, setMociData] = useState<MociMemberRow[]>([]);
  const [mociLoading, setMociLoading] = useState(false);
  const [mociPeriod, setMociPeriod] = useState<ChartPeriod>('monthly');

  // Per-member invoice log drawer/dialog
  const [logOpen, setLogOpen] = useState(false);
  const [logLoading, setLogLoading] = useState(false);
  const [logRows, setLogRows] = useState<MemberInvoiceLogRow[]>([]);
  const [logMemberName, setLogMemberName] = useState<string>('');
  const [logMemberId, setLogMemberId] = useState<string>('');
  // When set, the invoice log dialog drills down into a single Client File
  // group; otherwise it shows the Client File group list.
  const [logSelectedGroup, setLogSelectedGroup] = useState<{
    id: number;
    name: string;
  } | null>(null);

  // Edit member dialog
  const [editOpen, setEditOpen] = useState(false);
  const [editMember, setEditMember] = useState<TeamMember | null>(null);
  const [editName, setEditName] = useState('');
  const [editSubmitting, setEditSubmitting] = useState(false);

  // Remove member confirm dialog
  const [removeOpen, setRemoveOpen] = useState(false);
  const [removeMember, setRemoveMember] = useState<TeamMember | null>(null);
  const [removeSubmitting, setRemoveSubmitting] = useState(false);

  // Compliance report generation state — shared loading flag for all three
  // report types (firm-wide, individual member, team performance).
  const [reportGenerating, setReportGenerating] = useState(false);

  // Individual Member Report dialog state
  const [memberReportDialogOpen, setMemberReportDialogOpen] = useState(false);
  const [selectedReportMemberId, setSelectedReportMemberId] = useState<string>('');

  // First-time onboarding dialog — opens when the firm was just auto-provisioned
  // with a placeholder name so the admin must pick a real firm name.
  const [onboardingOpen, setOnboardingOpen] = useState(false);
  const [onboardingInitialName, setOnboardingInitialName] = useState<string>('');

  // ── Ensure firm exists (auto-provision) ──────────────────────────────────
  const ensureFirmExists = useCallback(async (): Promise<boolean> => {
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/setup',
        method: 'POST',
        data: {},
      });
      const data = resp.data as {
        firm_id: number;
        firm_name: string;
        message: string;
        needs_onboarding?: boolean;
      };
      if (data.firm_id) {
        if (data.message === 'Firm created and user set as admin') {
          // Skip the generic toast when onboarding will take over the UI;
          // a success toast is already shown after the admin saves.
          if (!data.needs_onboarding) {
            toast.success(`Firm "${data.firm_name}" has been created`);
          }
        }
        if (data.needs_onboarding) {
          setOnboardingInitialName(data.firm_name || '');
          setOnboardingOpen(true);
        }
        return true;
      }
      return false;
    } catch (err) {
      console.error('Firm setup error:', err);
      return false;
    }
  }, []);

  // ── Data fetching ────────────────────────────────────────────────────────
  const fetchDashboard = useCallback(async () => {
    if (!user) return;
    try {
      setLoading(true);
      setError(null);

      const firmReady = await ensureFirmExists();
      if (!firmReady) {
        setError('Unable to set up your firm. Please try again or contact support.');
        return;
      }

      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/dashboard',
        method: 'GET',
        data: {},
      });
      setDashboardData(resp.data as FirmDashboardData);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load dashboard';
      setError(message);
      console.error('Dashboard fetch error:', err);
    } finally {
      setLoading(false);
    }
  }, [user, ensureFirmExists]);

  const fetchTeamPerformance = useCallback(
    async (period: ChartPeriod) => {
      if (!user) return;
      try {
        setPerfLoading(true);
        const resp = await client.apiCall.invoke({
          url: `/api/v1/firm-admin/team-performance?period=${period}`,
          method: 'GET',
          data: {},
        });
        const data = resp.data as { items: TeamPerformanceRow[] };
        setPerfData(data.items || []);
      } catch (err) {
        console.error('Team performance fetch error:', err);
        setPerfData([]);
      } finally {
        setPerfLoading(false);
      }
    },
    [user],
  );

  const fetchMociByMember = useCallback(
    async (period: ChartPeriod) => {
      if (!user) return;
      try {
        setMociLoading(true);
        const resp = await client.apiCall.invoke({
          url: `/api/v1/firm-admin/moci-compliance-by-member?period=${period}`,
          method: 'GET',
          data: {},
        });
        const data = resp.data as { members: MociMemberRow[] };
        setMociData(data.members || []);
      } catch (err) {
        console.error('MOCI by member fetch error:', err);
        setMociData([]);
      } finally {
        setMociLoading(false);
      }
    },
    [user],
  );

  useEffect(() => {
    if (user) {
      fetchDashboard();
    }
  }, [user, fetchDashboard]);

  useEffect(() => {
    if (user) {
      fetchTeamPerformance(perfPeriod);
    }
  }, [user, fetchTeamPerformance, perfPeriod]);

  useEffect(() => {
    if (user) {
      fetchMociByMember(mociPeriod);
    }
  }, [user, fetchMociByMember, mociPeriod]);

  // ── Team invites: load list ──────────────────────────────────────────────
  const loadTeamInvites = useCallback(async () => {
    setInvitesLoading(true);
    try {
      const resp = await client.get<{ invites: TeamInvite[] }>(
        '/api/v1/firm-admin/team-invites',
      );
      setTeamInvites(resp.data?.invites || []);
    } catch (err) {
      console.warn('Failed to load team invites', err);
    } finally {
      setInvitesLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading && user?.firm_id) {
      loadTeamInvites();
    }
  }, [authLoading, user?.firm_id, loadTeamInvites]);

  // ── Invite handler ───────────────────────────────────────────────────────
  const handleInviteMember = async () => {
    const email = inviteEmail.trim().toLowerCase();
    if (!email) {
      toast.error('Please enter an email address');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      toast.error('Please enter a valid email address');
      return;
    }

    setInviteSubmitting(true);
    try {
      const resp = await client.post<{
        success: boolean;
        invite: TeamInvite;
      }>('/api/v1/firm-admin/team-invites', {
        invitee_email: email,
        invitee_name: inviteName.trim() || undefined,
        expires_in_days: 14,
      });
      const newInvite = resp.data?.invite;
      toast.success(`Invitation sent to ${email}`, {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
      if (newInvite) {
        setTeamInvites((prev) => [
          { ...newInvite, invitee_name: inviteName.trim() || newInvite.invitee_name },
          ...prev,
        ]);
      } else {
        loadTeamInvites();
      }
      setInviteEmail('');
      setInviteName('');
      setShowInviteDialog(false);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to send invitation';
      toast.error(msg);
    } finally {
      setInviteSubmitting(false);
    }
  };

  // ── Copy invite link / Revoke ────────────────────────────────────────────
  const handleCopyInviteLink = async (link: string | null) => {
    if (!link) return;
    try {
      await navigator.clipboard.writeText(link);
      toast.success('Invite link copied');
    } catch {
      toast.error('Failed to copy link');
    }
  };

  const handleRevokeInvite = async (invite: TeamInvite) => {
    if (invite.status !== 'pending') return;
    if (!window.confirm(`Revoke invitation for ${invite.invitee_email}?`)) return;
    try {
      await client.delete(`/api/v1/firm-admin/team-invites/${invite.id}`);
      setTeamInvites((prev) => prev.filter((i) => i.id !== invite.id));
      toast.success('Invitation revoked');
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to revoke invitation';
      toast.error(msg);
    }
  };

  // ── Per-member invoice log ───────────────────────────────────────────────
  const openMemberLog = async (
    member: TeamMember,
    options?: { group?: { id: number; name: string } | null },
  ) => {
    setLogMemberName(member.name || member.email || member.user_id.slice(0, 8));
    setLogMemberId(member.user_id);
    setLogSelectedGroup(options?.group ?? null);
    setLogOpen(true);
    setLogLoading(true);
    setLogRows([]);
    try {
      const resp = await client.apiCall.invoke({
        url: `/api/v1/firm-admin/team-members/${member.user_id}/invoices`,
        method: 'GET',
        data: { limit: '100' },
      });
      const data = resp.data as { items: MemberInvoiceLogRow[] };
      // Exclude canceled invoices from the log view
      const filtered = (data.items || []).filter(
        (row) => !CANCELED_STATUSES.has((row.status || '').toLowerCase()),
      );
      setLogRows(filtered);
    } catch (err) {
      console.error('Member invoice log fetch error:', err);
      toast.error('Failed to load invoice log');
    } finally {
      setLogLoading(false);
    }
  };

  // If we just returned from the invoice detail page, re-open the dialog at
  // the exact group the user was viewing. The invoice detail page passes
  // this context back via location.state.reopenFirmLog.
  useEffect(() => {
    const state = location.state as
      | {
          reopenFirmLog?: {
            memberId: string;
            memberName: string;
            group: { id: number; name: string } | null;
          };
        }
      | null;
    const reopen = state?.reopenFirmLog;
    if (!reopen) return;
    // Clear the state so a manual refresh doesn't re-trigger this effect.
    navigate(location.pathname, { replace: true, state: null });
    // We don't have the full TeamMember record here, but openMemberLog only
    // needs user_id + a display name, so we synthesize a minimal shape.
    openMemberLog(
      {
        user_id: reopen.memberId,
        name: reopen.memberName,
        email: '',
        role: 'member',
        invoice_count_this_month: 0,
      } as unknown as TeamMember,
      { group: reopen.group },
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.state]);

  // ── Edit / Remove handlers ───────────────────────────────────────────────
  const openEditDialog = (member: TeamMember) => {
    setEditMember(member);
    setEditName(member.name || '');
    setEditOpen(true);
  };

  const handleSaveEdit = async () => {
    if (!editMember) return;
    const trimmed = editName.trim();
    if (!trimmed) {
      toast.error('Name cannot be empty');
      return;
    }
    setEditSubmitting(true);
    try {
      await client.apiCall.invoke({
        url: `/api/v1/firm-admin/team-members/${editMember.user_id}`,
        method: 'PATCH',
        data: { name: trimmed },
      });
      toast.success('Team member updated');
      // Update local state optimistically
      setDashboardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          team_members: prev.team_members.map((m) =>
            m.user_id === editMember.user_id ? { ...m, name: trimmed } : m,
          ),
        };
      });
      setEditOpen(false);
      setEditMember(null);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to update team member';
      toast.error(msg);
    } finally {
      setEditSubmitting(false);
    }
  };

  const openRemoveDialog = (member: TeamMember) => {
    setRemoveMember(member);
    setRemoveOpen(true);
  };

  const handleConfirmRemove = async () => {
    if (!removeMember) return;
    setRemoveSubmitting(true);
    try {
      await client.apiCall.invoke({
        url: `/api/v1/firm-admin/team-members/${removeMember.user_id}`,
        method: 'DELETE',
        data: {},
      });
      toast.success(
        `${removeMember.name || removeMember.email || 'Team member'} removed from firm`,
      );
      // Remove from local list
      setDashboardData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          team_members: prev.team_members.filter(
            (m) => m.user_id !== removeMember.user_id,
          ),
        };
      });
      setRemoveOpen(false);
      setRemoveMember(null);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to remove team member';
      toast.error(msg);
    } finally {
      setRemoveSubmitting(false);
    }
  };

  // ── Report PDF generators ────────────────────────────────────────────────
  // All three reports share a single `reportGenerating` spinner so we can
  // disable the Reports trigger button while any one is in flight.

  /** Toast palette for success notifications — kept identical to the
   *  invite-success toast so report-related feedback feels consistent with
   *  the rest of the dashboard. */
  const successToastStyle = {
    background: '#065f46',
    color: '#ffffff',
    border: '1px solid #059669',
  };

  const handleDownloadComplianceReport = async () => {
    if (reportGenerating) return;
    setReportGenerating(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/compliance-report',
        method: 'GET',
        data: {},
      });
      const data = resp.data as ComplianceReportData;
      generateComplianceReportPDF(data);
      toast.success('Firm-wide compliance report downloaded', {
        style: successToastStyle,
      });
    } catch (err: unknown) {
      console.error('Compliance report error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to generate compliance report';
      toast.error(msg);
    } finally {
      setReportGenerating(false);
    }
  };

  /** Generate the per-member compliance PDF for the member the admin picked
   *  inside the member-selection dialog. */
  const handleDownloadMemberComplianceReport = async () => {
    if (reportGenerating) return;
    if (!selectedReportMemberId) {
      toast.error('Please select a team member');
      return;
    }
    setReportGenerating(true);
    try {
      const resp = await client.apiCall.invoke({
        url: `/api/v1/firm-admin/compliance-report/member/${selectedReportMemberId}`,
        method: 'GET',
        data: {},
      });
      const data = resp.data as MemberComplianceReportData;
      generateMemberComplianceReportPDF(data);
      toast.success(
        `Individual compliance report for ${data.member.name} downloaded`,
        { style: successToastStyle },
      );
      setMemberReportDialogOpen(false);
      setSelectedReportMemberId('');
    } catch (err: unknown) {
      console.error('Member compliance report error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to generate member compliance report';
      toast.error(msg);
    } finally {
      setReportGenerating(false);
    }
  };

  /** Generate the team performance PDF (invoices counts, usage vs limit,
   *  confidence, active days, last active). */
  const handleDownloadTeamPerformanceReport = async () => {
    if (reportGenerating) return;
    setReportGenerating(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/team-performance-report',
        method: 'GET',
        data: {},
      });
      const data = resp.data as TeamPerformanceReportData;
      generateTeamPerformanceReportPDF(data);
      toast.success('Team performance report downloaded', {
        style: successToastStyle,
      });
    } catch (err: unknown) {
      console.error('Team performance report error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to generate team performance report';
      toast.error(msg);
    } finally {
      setReportGenerating(false);
    }
  };

  // ── XBRL Readiness Report (firm-wide PDF) ───────────────────────────────
  // Fetches the per-firm XBRL readiness aggregation and renders it as a
  // branded PDF. Shares the same `reportGenerating` spinner as the other
  // reports so the Reports dropdown trigger stays consistent.
  const handleDownloadXbrlReadinessReport = async () => {
    if (reportGenerating) return;
    setReportGenerating(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/xbrl-readiness-report',
        method: 'GET',
        data: {},
      });
      const data = resp.data as XbrlReadinessReportData;
      generateXbrlReadinessReportPDF(data);
      toast.success('XBRL readiness report downloaded', {
        style: successToastStyle,
      });
    } catch (err: unknown) {
      console.error('XBRL readiness report error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to generate XBRL readiness report';
      toast.error(msg);
    } finally {
      setReportGenerating(false);
    }
  };

  // ── XBRL Readiness Stat Card Modal ──────────────────────────────────────
  // Opening the stat card fetches the firm-wide breakdown (by client and by
  // member) and displays it in a dialog so admins can drill into the number
  // without leaving the dashboard.
  const [xbrlDetailOpen, setXbrlDetailOpen] = useState(false);
  const [xbrlDetailLoading, setXbrlDetailLoading] = useState(false);
  const [xbrlDetail, setXbrlDetail] = useState<XbrlReadinessReportData | null>(
    null,
  );

  const openXbrlReadinessDetail = async () => {
    setXbrlDetailOpen(true);
    if (xbrlDetailLoading) return;
    setXbrlDetailLoading(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/xbrl-readiness-detail',
        method: 'GET',
        data: {},
      });
      setXbrlDetail(resp.data as XbrlReadinessReportData);
    } catch (err: unknown) {
      console.error('XBRL readiness detail error:', err);
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || 'Failed to load XBRL readiness breakdown';
      toast.error(msg);
    } finally {
      setXbrlDetailLoading(false);
    }
  };

  // ── Build chart data: single-series bar chart per selected period ──────
  // The backend now returns a single bucket per team member for the chosen
  // period (daily / weekly / monthly). We collapse all buckets into one
  // "count" so the chart renders a single bar per member.
  const chartRows = perfData
    .map((row) => {
      const count = (row.monthly || []).reduce(
        (sum, m) => sum + (m.count || 0),
        0,
      );
      return { user: row.name, count };
    })
    .filter((r) => r.count > 0);

  // ── Loading / Error states ───────────────────────────────────────────────
  if (authLoading) {
    return (
      <div className="min-h-screen bg-light-grey flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-gold" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="min-h-screen bg-light-grey">
        <Header />
        <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="bg-white premium-shadow p-12 text-center">
            <ShieldAlert className="w-12 h-12 mx-auto mb-4 text-gold" />
            <h2 className="text-2xl font-heading font-bold text-navy mb-2">
              Access Restricted
            </h2>
            <p className="font-body text-gray-500 mb-6">{error}</p>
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

  const overview = dashboardData?.overview;
  const teamMembers = dashboardData?.team_members || [];
  const perUserLimit = dashboardData?.per_user_limit ?? null;
  const tier = dashboardData?.tier || 'Starter';

  // ── Usage alerts (per-user limit) ───────────────────────────────────────
  // Flag team members who are approaching (≥80%) or exceeding (≥100%)
  // their monthly invoice limit. Skipped entirely for Unlimited tier.
  const usageAlerts = (() => {
    if (perUserLimit == null || perUserLimit <= 0) {
      return { over: [] as TeamMember[], near: [] as TeamMember[] };
    }
    const over: TeamMember[] = [];
    const near: TeamMember[] = [];
    teamMembers.forEach((m) => {
      const pct = (m.invoice_count_this_month / perUserLimit) * 100;
      if (pct >= 100) over.push(m);
      else if (pct >= 80) near.push(m);
    });
    return { over, near };
  })();
  const hasUsageAlert =
    usageAlerts.over.length > 0 || usageAlerts.near.length > 0;

  // ── MOCI Compliance by Member (second chart data) ───────────────────────
  // Built from the period-scoped MOCI-by-member endpoint. Members with no
  // scored invoices in the selected period are excluded.
  const mociChartRows = mociData
    .filter((m) => m.avg_moci != null)
    .map((m) => ({
      name: m.name || '—',
      moci: Number((m.avg_moci as number).toFixed(1)),
      invoices: m.invoices_count,
    }))
    .sort((a, b) => b.moci - a.moci);

  /** MOCI bar color — mirrors the per-member row rubric used in the table
   * (≥8 strong, 5–7.9 moderate, <5 weak). Exact hex kept in sync with the
   * brand palette in lib/complianceReport.ts. */
  const mociBarColor = (v: number): string => {
    if (v >= 8) return '#1B5E20'; // strong / green
    if (v >= 5) return '#C9A84C'; // moderate / gold
    return '#8B1A1A'; // weak / burgundy
  };

  const pendingInvites = teamInvites.filter((i) => i.status === 'pending');
  const hasPendingInvites = pendingInvites.length > 0;
  // Show the full invite list (pending + recent) only when at least one is pending.
  const showInvitesSection = hasPendingInvites;

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div className="min-h-screen bg-light-grey">
      <Header />

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        {/* Page Title */}
        <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4 mb-8">
          <div>
            <h1 className="text-3xl font-heading font-bold text-navy">
              Firm Admin Dashboard
            </h1>
            <p className="font-body text-gray-500 mt-1">
              Firm-wide filing readiness and team management
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            {/* Reports dropdown — replaces the single "Download Compliance
                Report" button and exposes three distinct PDF reports. */}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button
                  variant="outline"
                  size="sm"
                  disabled={reportGenerating || loading}
                  className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
                >
                  {reportGenerating ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4 mr-2" />
                  )}
                  {reportGenerating ? 'Generating…' : 'Reports'}
                  <ChevronDown className="w-4 h-4 ml-2" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent
                align="end"
                className="w-64 bg-white border border-navy/15"
              >
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    handleDownloadComplianceReport();
                  }}
                  disabled={reportGenerating}
                  className="font-body text-navy cursor-pointer focus:bg-gold/10 focus:text-navy"
                >
                  <ShieldCheck className="w-4 h-4 mr-2 text-gold" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold">
                      Firm-Wide Compliance Report
                    </span>
                    <span className="text-[11px] text-navy/60">
                      All members, this month
                    </span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    setSelectedReportMemberId('');
                    setMemberReportDialogOpen(true);
                  }}
                  disabled={reportGenerating || teamMembers.length === 0}
                  className="font-body text-navy cursor-pointer focus:bg-gold/10 focus:text-navy"
                >
                  <UserCheck className="w-4 h-4 mr-2 text-gold" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold">
                      Individual Member Report
                    </span>
                    <span className="text-[11px] text-navy/60">
                      Select one team member
                    </span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    handleDownloadTeamPerformanceReport();
                  }}
                  disabled={reportGenerating}
                  className="font-body text-navy cursor-pointer focus:bg-gold/10 focus:text-navy"
                >
                  <BarChart3 className="w-4 h-4 mr-2 text-gold" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold">
                      Team Performance Report
                    </span>
                    <span className="text-[11px] text-navy/60">
                      Usage, confidence, activity
                    </span>
                  </div>
                </DropdownMenuItem>
                <DropdownMenuItem
                  onSelect={(e) => {
                    e.preventDefault();
                    handleDownloadXbrlReadinessReport();
                  }}
                  disabled={reportGenerating}
                  className="font-body text-navy cursor-pointer focus:bg-gold/10 focus:text-navy"
                >
                  <FileDown className="w-4 h-4 mr-2 text-gold" />
                  <div className="flex flex-col">
                    <span className="text-sm font-semibold">
                      XBRL Readiness Report
                    </span>
                    <span className="text-[11px] text-navy/60">
                      Firm-wide readiness breakdown
                    </span>
                  </div>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              variant="outline"
              size="sm"
              onClick={() => navigate('/firm-settings')}
              className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
              title="Firm Settings"
            >
              <Settings className="w-4 h-4 mr-2" />
              Firm Settings
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                fetchDashboard();
                fetchTeamPerformance(perfPeriod);
                fetchMociByMember(mociPeriod);
              }}
              disabled={loading}
              className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
            >
              <RefreshCw
                className={`w-4 h-4 mr-2 ${loading ? 'animate-spin' : ''}`}
              />
              Refresh
            </Button>
          </div>
        </div>

        {loading ? (
          <div className="flex items-center justify-center py-24">
            <Loader2 className="w-8 h-8 animate-spin text-gold" />
          </div>
        ) : (
          <>
            {/* ── USAGE ALERT BANNER (per-user monthly cap) ─────────────── */}
            {hasUsageAlert && (
              <div className="mb-6 space-y-3">
                {usageAlerts.over.length > 0 && (
                  <div
                    className="premium-shadow-md p-4 flex items-start gap-3 border-l-4"
                    style={{
                      backgroundColor: '#FDF2F2',
                      borderLeftColor: '#8B1A1A',
                    }}
                  >
                    <AlertTriangle
                      className="w-5 h-5 mt-0.5 flex-shrink-0"
                      style={{ color: '#8B1A1A' }}
                    />
                    <div className="flex-1 min-w-0">
                      <div
                        className="font-heading font-bold text-sm mb-1"
                        style={{ color: '#8B1A1A' }}
                      >
                        {usageAlerts.over.length} member
                        {usageAlerts.over.length === 1 ? '' : 's'} reached the{' '}
                        {perUserLimit}-invoice monthly limit
                      </div>
                      <div className="font-body text-sm text-navy/80">
                        {usageAlerts.over
                          .slice(0, 5)
                          .map(
                            (m) =>
                              `${m.name || m.email || '—'} (${m.invoice_count_this_month}/${perUserLimit})`,
                          )
                          .join(', ')}
                        {usageAlerts.over.length > 5
                          ? ` and ${usageAlerts.over.length - 5} more`
                          : ''}
                        . New invoice uploads are blocked until next month —
                        consider upgrading the firm tier.
                      </div>
                    </div>
                  </div>
                )}
                {usageAlerts.near.length > 0 && (
                  <div className="premium-shadow-md p-4 flex items-start gap-3 border-l-4 bg-amber-50 border-l-amber-500">
                    <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0 text-amber-600" />
                    <div className="flex-1 min-w-0">
                      <div className="font-heading font-bold text-sm text-amber-800 mb-1">
                        {usageAlerts.near.length} member
                        {usageAlerts.near.length === 1 ? '' : 's'} approaching
                        the {perUserLimit}-invoice monthly limit (≥80%)
                      </div>
                      <div className="font-body text-sm text-navy/80">
                        {usageAlerts.near
                          .slice(0, 5)
                          .map(
                            (m) =>
                              `${m.name || m.email || '—'} (${m.invoice_count_this_month}/${perUserLimit})`,
                          )
                          .join(', ')}
                        {usageAlerts.near.length > 5
                          ? ` and ${usageAlerts.near.length - 5} more`
                          : ''}
                        .
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* 1. OVERVIEW CARDS — filing-readiness supervisory stats.
                Rebrand hides the invoice-count / MOCI-average cards and
                surfaces client-file readiness instead. Card values are
                derived from the XBRL detail dataset (lazy-loaded when the
                modal opens); until it loads we fall back to the overview
                readiness percentage. No DB schema changes. */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
              {[
                {
                  label: 'Total Client Files',
                  value:
                    xbrlDetail && xbrlDetail.total_scored != null
                      ? String(xbrlDetail.total_scored)
                      : '—',
                  icon: FileText,
                  color: 'text-navy',
                  clickable: true,
                  onClick: openXbrlReadinessDetail,
                  ariaLabel: 'Open filing readiness breakdown',
                },
                {
                  label: 'Ready for Filing',
                  value:
                    xbrlDetail && xbrlDetail.ready_count != null
                      ? String(xbrlDetail.ready_count)
                      : overview?.xbrl_readiness_this_month == null
                        ? '—'
                        : String(overview.xbrl_readiness_this_month.toFixed(1)) + '%',
                  icon: ShieldCheck,
                  color: 'text-gold',
                  clickable: true,
                  onClick: openXbrlReadinessDetail,
                  ariaLabel: 'Open filing readiness breakdown',
                },
                {
                  label: 'Not Ready Yet',
                  value:
                    xbrlDetail && xbrlDetail.total_scored != null && xbrlDetail.ready_count != null
                      ? String(Math.max(xbrlDetail.total_scored - xbrlDetail.ready_count, 0))
                      : '—',
                  icon: AlertTriangle,
                  color: 'text-navy',
                  clickable: true,
                  onClick: openXbrlReadinessDetail,
                  ariaLabel: 'Open filing readiness breakdown',
                },
                {
                  label: 'Active Users This Month',
                  value: String(overview?.active_users_this_month ?? 0),
                  icon: UserCheck,
                  color: 'text-gold',
                },
              ].map((card) => {
                const isClickable = Boolean(
                  (card as { clickable?: boolean }).clickable,
                );
                const handleClick = (card as { onClick?: () => void }).onClick;
                const ariaLabel = (card as { ariaLabel?: string }).ariaLabel;
                return (
                  <div
                    key={card.label}
                    role={isClickable ? 'button' : undefined}
                    tabIndex={isClickable ? 0 : undefined}
                    aria-label={isClickable ? ariaLabel : undefined}
                    onClick={
                      isClickable && handleClick
                        ? () => handleClick()
                        : undefined
                    }
                    onKeyDown={
                      isClickable && handleClick
                        ? (e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              handleClick();
                            }
                          }
                        : undefined
                    }
                    className={`bg-white p-5 premium-shadow-md ${
                      isClickable
                        ? 'cursor-pointer transition-shadow hover:premium-shadow-lg hover:bg-gold/5 focus:outline-none focus:ring-2 focus:ring-gold/40'
                        : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 mb-3">
                      <div className="w-10 h-10 bg-navy/5 flex items-center justify-center">
                        <card.icon className={`w-5 h-5 ${card.color}`} />
                      </div>
                    </div>
                    <div className="text-sm font-body text-gray-500 flex items-center justify-between">
                      <span>{card.label}</span>
                      {isClickable && (
                        <span className="text-[11px] font-semibold text-gold">
                          View details →
                        </span>
                      )}
                    </div>
                    <div className="text-2xl font-heading font-bold text-navy mt-1">
                      {card.value}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* ── TEAM PERFORMANCE CHART (grouped by month, last 3 months) ── */}
            <div className="bg-white premium-shadow-md p-6 mb-8">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-heading font-bold text-navy mb-1 flex items-center gap-2">
                    <BarChart3 className="w-5 h-5 text-gold" />
                    Team Performance
                  </h2>
                  <p className="text-sm font-body text-gray-400">
                    {PERIOD_SUBTITLE[perfPeriod]}
                  </p>
                </div>
                <ToggleGroup
                  type="single"
                  size="sm"
                  value={perfPeriod}
                  onValueChange={(v) => {
                    if (v === 'daily' || v === 'weekly' || v === 'monthly') {
                      setPerfPeriod(v);
                    }
                  }}
                  className="bg-light-grey border border-navy/10 p-0.5"
                >
                  <ToggleGroupItem
                    value="daily"
                    className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                  >
                    Daily
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="weekly"
                    className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                  >
                    Weekly
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="monthly"
                    className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                  >
                    Monthly
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              {perfLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-gold" />
                </div>
              ) : chartRows.length === 0 ? (
                <p className="font-body text-gray-400 text-center py-8">
                  {EMPTY_STATE_COPY[perfPeriod]}
                </p>
              ) : (
                <ResponsiveContainer width="100%" height={340}>
                  <BarChart
                    data={chartRows}
                    margin={{ top: 5, right: 20, left: 0, bottom: 5 }}
                    barCategoryGap="25%"
                    barGap={4}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5E7EB" />
                    <XAxis
                      dataKey="user"
                      tick={{ fontSize: 12, fill: '#6B7280' }}
                      axisLine={{ stroke: '#D1D5DB' }}
                      tickLine={false}
                      interval={0}
                    />
                    <YAxis
                      tick={{ fontSize: 12, fill: '#1B2A4A' }}
                      axisLine={{ stroke: '#1B2A4A' }}
                      tickLine={false}
                      allowDecimals={false}
                      label={{
                        value: 'Invoices',
                        angle: -90,
                        position: 'insideLeft',
                        style: { fill: '#1B2A4A', fontSize: 12 },
                      }}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1B2A4A',
                        border: 'none',
                        borderRadius: '4px',
                        color: '#fff',
                        fontSize: 12,
                      }}
                      labelStyle={{ color: '#C9A84C', fontWeight: 'bold' }}
                    />
                    <Legend
                      wrapperStyle={{ fontSize: 12, color: '#1B2A4A' }}
                    />
                    <Bar
                      dataKey="count"
                      name="Invoices"
                      fill={MONTH_BAR_COLORS[2]}
                      radius={[2, 2, 0, 0]}
                    />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            {/* ── MOCI COMPLIANCE BY MEMBER (second chart) ────────────────
                 Hidden by the QaydReady rebrand — MOCI compliance metrics
                 are removed from the firm admin dashboard UI. The chart
                 markup is kept as-is behind a `false` guard so it can be
                 restored without re-writing all the render logic. */}
            {/* eslint-disable-next-line no-constant-binary-expression */}
            {false && (
            <div className="bg-white premium-shadow-md p-6 mb-8">
              <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-heading font-bold text-navy mb-1 flex items-center gap-2">
                    <ShieldCheck className="w-5 h-5 text-gold" />
                    MOCI Compliance by Member
                  </h2>
                  <p className="text-sm font-body text-gray-400">
                    {MOCI_SUBTITLE[mociPeriod]}
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <ToggleGroup
                    type="single"
                    size="sm"
                    value={mociPeriod}
                    onValueChange={(v) => {
                      if (v === 'daily' || v === 'weekly' || v === 'monthly') {
                        setMociPeriod(v);
                      }
                    }}
                    className="bg-light-grey border border-navy/10 p-0.5"
                  >
                    <ToggleGroupItem
                      value="daily"
                      className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                    >
                      Daily
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="weekly"
                      className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                    >
                      Weekly
                    </ToggleGroupItem>
                    <ToggleGroupItem
                      value="monthly"
                      className="data-[state=on]:bg-navy data-[state=on]:text-gold text-navy font-body text-xs"
                    >
                      Monthly
                    </ToggleGroupItem>
                  </ToggleGroup>
                  <div className="flex items-center gap-3 text-xs font-body text-navy/70">
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block w-3 h-3"
                        style={{ backgroundColor: '#1B5E20' }}
                      />
                      ≥ 8 Strong
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block w-3 h-3"
                        style={{ backgroundColor: '#C9A84C' }}
                      />
                      5–7.9 Moderate
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span
                        className="inline-block w-3 h-3"
                        style={{ backgroundColor: '#8B1A1A' }}
                      />
                      &lt; 5 Weak
                    </span>
                  </div>
                </div>
              </div>

              {mociLoading ? (
                <div className="flex items-center justify-center py-16">
                  <Loader2 className="w-6 h-6 animate-spin text-gold" />
                </div>
              ) : mociChartRows.length === 0 ? (
                <p className="font-body text-gray-400 text-center py-8">
                  {EMPTY_STATE_MOCI[mociPeriod]}
                </p>
              ) : (
                <ResponsiveContainer
                  width="100%"
                  height={Math.max(260, mociChartRows.length * 44 + 60)}
                >
                  <BarChart
                    data={mociChartRows}
                    layout="vertical"
                    margin={{ top: 5, right: 30, left: 20, bottom: 5 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      stroke="#E5E7EB"
                      horizontal={false}
                    />
                    <XAxis
                      type="number"
                      domain={[0, 10]}
                      tick={{ fontSize: 12, fill: '#1B2A4A' }}
                      axisLine={{ stroke: '#1B2A4A' }}
                      tickLine={false}
                      allowDecimals={true}
                      label={{
                        value: 'Avg MOCI Score',
                        position: 'insideBottom',
                        offset: -2,
                        style: { fill: '#1B2A4A', fontSize: 12 },
                      }}
                    />
                    <YAxis
                      type="category"
                      dataKey="name"
                      width={140}
                      tick={{ fontSize: 12, fill: '#1B2A4A' }}
                      axisLine={{ stroke: '#D1D5DB' }}
                      tickLine={false}
                      interval={0}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#1B2A4A',
                        border: 'none',
                        borderRadius: '4px',
                        color: '#fff',
                        fontSize: 12,
                      }}
                      labelStyle={{ color: '#C9A84C', fontWeight: 'bold' }}
                      formatter={(
                        value: number | string,
                        _name: string,
                        entry: { payload?: { invoices?: number } },
                      ) => {
                        const invoices = entry?.payload?.invoices ?? 0;
                        return [
                          `${value}/10 • ${invoices} invoice${invoices === 1 ? '' : 's'}`,
                          'Avg MOCI',
                        ];
                      }}
                    />
                    <Bar
                      dataKey="moci"
                      radius={[0, 2, 2, 0]}
                      isAnimationActive={false}
                    >
                      {mociChartRows.map((row) => (
                        <Cell
                          key={row.name}
                          fill={mociBarColor(row.moci)}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>

            )}

            {/* TEAM MANAGEMENT SECTION (Firm-Wide Invoices section removed entirely) */}
            <div className="bg-white premium-shadow-md p-6">
              <div className="flex items-center justify-between mb-6">
                <h2 className="text-xl font-heading font-bold text-navy flex items-center gap-2">
                  <Users className="w-5 h-5 text-gold" />
                  Team Management
                </h2>
                <Button
                  size="sm"
                  onClick={() => setShowInviteDialog(true)}
                  className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
                >
                  <UserPlus className="w-4 h-4 mr-2" />
                  Invite Member
                </Button>
              </div>

              {/* Team Invitations subsection — only visible when at least one pending invite */}
              {showInvitesSection && (
                <div className="mb-6 border border-navy/10 bg-light-grey/40">
                  <div className="flex items-center justify-between px-4 py-3 border-b border-navy/10">
                    <h3 className="text-sm font-heading font-bold text-navy flex items-center gap-2">
                      <Mail className="w-4 h-4 text-gold" />
                      Team Invitations
                      <span className="text-xs font-body font-normal text-navy/60">
                        ({pendingInvites.length} pending)
                      </span>
                    </h3>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={loadTeamInvites}
                      disabled={invitesLoading}
                      className="border-navy/20 text-navy font-body text-xs h-7"
                    >
                      <RefreshCw
                        className={`w-3 h-3 mr-1 ${invitesLoading ? 'animate-spin' : ''}`}
                      />
                      Refresh
                    </Button>
                  </div>
                  <div className="overflow-x-auto">
                    <Table>
                      <TableHeader>
                        <TableRow className="bg-navy/5">
                          <TableHead className="font-body font-semibold text-navy text-xs">
                            Email
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-xs">
                            Status
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-xs">
                            Sent
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-xs">
                            Expires
                          </TableHead>
                          <TableHead className="font-body font-semibold text-navy text-xs text-right">
                            Actions
                          </TableHead>
                        </TableRow>
                      </TableHeader>
                      <TableBody>
                        {teamInvites.map((inv, idx) => {
                          const statusClasses =
                            inv.status === 'accepted'
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : inv.status === 'expired'
                                ? 'bg-gray-100 text-gray-600 border-gray-200'
                                : 'bg-amber-50 text-amber-700 border-amber-200';
                          const StatusIcon =
                            inv.status === 'accepted'
                              ? CheckCircle2
                              : inv.status === 'expired'
                                ? X
                                : Clock;
                          const fmt = (iso: string | null) => {
                            if (!iso) return '—';
                            try {
                              return new Date(iso).toLocaleDateString();
                            } catch {
                              return iso;
                            }
                          };
                          return (
                            <TableRow
                              key={inv.id}
                              className={`${idx % 2 === 1 ? 'bg-light-grey/60' : 'bg-white'} hover:bg-gold/5 transition-colors`}
                            >
                              <TableCell className="font-body text-sm text-navy">
                                {inv.invitee_email || '—'}
                              </TableCell>
                              <TableCell>
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 text-xs font-body font-semibold border ${statusClasses}`}
                                >
                                  <StatusIcon className="w-3 h-3" />
                                  {inv.status}
                                </span>
                              </TableCell>
                              <TableCell className="font-mono text-xs text-navy/70">
                                {fmt(inv.created_at)}
                              </TableCell>
                              <TableCell className="font-mono text-xs text-navy/70">
                                {fmt(inv.expires_at)}
                              </TableCell>
                              <TableCell className="text-right">
                                <div className="inline-flex items-center gap-1">
                                  {inv.status === 'pending' && inv.invite_link && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleCopyInviteLink(inv.invite_link)}
                                      className="border-navy/20 text-navy font-body text-xs h-7 px-2"
                                      title="Copy invite link"
                                    >
                                      <Copy className="w-3 h-3" />
                                    </Button>
                                  )}
                                  {inv.status === 'pending' && (
                                    <Button
                                      size="sm"
                                      variant="outline"
                                      onClick={() => handleRevokeInvite(inv)}
                                      className="border-red-300 text-red-600 font-body text-xs h-7 px-2 hover:bg-red-50"
                                      title="Revoke invitation"
                                    >
                                      <X className="w-3 h-3" />
                                    </Button>
                                  )}
                                </div>
                              </TableCell>
                            </TableRow>
                          );
                        })}
                      </TableBody>
                    </Table>
                  </div>
                </div>
              )}

              {/* Members table — rows are directly clickable to open invoice log */}
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow className="bg-navy/5">
                      <TableHead className="font-body font-semibold text-navy">
                        Name
                      </TableHead>
                      <TableHead className="font-body font-semibold text-navy">
                        Email
                      </TableHead>
                      <TableHead className="font-body font-semibold text-navy">
                        Role
                      </TableHead>
                      <TableHead className="font-body font-semibold text-navy">
                        Usage This Month
                      </TableHead>
                      {/* Avg Compliance column hidden by QaydReady rebrand. */}
                      {/* eslint-disable-next-line no-constant-binary-expression */}
                      {false && (
                      <TableHead className="font-body font-semibold text-navy">
                        Avg Compliance
                      </TableHead>
                      )}
                      <TableHead className="font-body font-semibold text-navy">
                        Last Login (AST)
                      </TableHead>
                      <TableHead className="font-body font-semibold text-navy text-right">
                        Actions
                      </TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {teamMembers.length === 0 ? (
                      <TableRow>
                        <TableCell
                          colSpan={6}
                          className="text-center py-8 font-body text-gray-400"
                        >
                          No team members found.
                        </TableCell>
                      </TableRow>
                    ) : (
                      teamMembers.map((member, idx) => {
                        const used = member.invoice_count_this_month;
                        const unlimited = perUserLimit == null;
                        const pct = unlimited
                          ? 0
                          : Math.min(
                              Math.round(
                                (used / Math.max(perUserLimit || 1, 1)) * 100,
                              ),
                              100,
                            );
                        const over = !unlimited && used >= (perUserLimit || 0);
                        const near = !unlimited && pct >= 80 && !over;
                        const isSelf =
                          !!user && String(user.id) === member.user_id;
                        return (
                          <TableRow
                            key={member.user_id}
                            className={`${idx % 2 === 1 ? 'bg-light-grey' : 'bg-white'} hover:bg-gold/5 transition-colors cursor-pointer`}
                            onClick={() => openMemberLog(member)}
                            title="Click row to view invoice log"
                          >
                            <TableCell className="font-body font-medium text-navy">
                              {member.name || '—'}
                            </TableCell>
                            <TableCell className="font-body text-navy/70 text-sm">
                              {member.email || '—'}
                            </TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex items-center px-2.5 py-0.5 text-xs font-body font-semibold border ${
                                  member.role === 'admin'
                                    ? 'bg-gold/15 text-gold border-gold/30'
                                    : 'bg-navy/5 text-navy border-navy/15'
                                }`}
                              >
                                {member.role || 'member'}
                              </span>
                            </TableCell>
                            <TableCell className="min-w-[180px]">
                              <div className="flex flex-col gap-1">
                                <div className="flex items-center justify-between text-xs font-mono">
                                  <span className="font-semibold text-navy">
                                    {used}
                                    <span className="text-gray-400 font-normal">
                                      {unlimited
                                        ? ' / ∞'
                                        : ` / ${perUserLimit}`}
                                    </span>
                                  </span>
                                  {!unlimited && (
                                    <span
                                      className={`text-[11px] font-body ${
                                        over
                                          ? 'text-red-600 font-semibold'
                                          : near
                                            ? 'text-amber-600 font-semibold'
                                            : 'text-gray-500'
                                      }`}
                                    >
                                      {pct}%
                                    </span>
                                  )}
                                </div>
                                {!unlimited && (
                                  <div className="h-1.5 bg-navy/5 overflow-hidden rounded-sm">
                                    <div
                                      className="h-full transition-all duration-500"
                                      style={{
                                        width: `${pct}%`,
                                        backgroundColor: over
                                          ? '#8B1A1A'
                                          : near
                                            ? '#D97706'
                                            : '#C9A84C',
                                      }}
                                    />
                                  </div>
                                )}
                              </div>
                            </TableCell>
                            {/* Avg Compliance cell hidden by QaydReady rebrand. */}
                            {/* eslint-disable-next-line no-constant-binary-expression */}
                            {false && (
                            <TableCell className="font-mono text-sm">
                              {(() => {
                                // Avg MOCI compliance for invoices processed
                                // this month. Thresholds mirror the per-invoice
                                // rubric: >=8 green, 5-7 amber, <5 red.
                                const avg = member.avg_moci_this_month;
                                if (avg == null) {
                                  return (
                                    <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border bg-gray-100 text-gray-500 border-gray-200">
                                      —/10
                                    </span>
                                  );
                                }
                                const color =
                                  avg >= 8
                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                    : avg >= 5
                                      ? 'bg-amber-50 text-amber-700 border-amber-200'
                                      : 'bg-red-50 text-red-700 border-red-200';
                                return (
                                  <span
                                    className={`inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border ${color}`}
                                  >
                                    {avg.toFixed(1)}/10
                                  </span>
                                );
                              })()}
                            </TableCell>
                            )}
                            <TableCell className="font-mono text-sm text-navy/70">
                              {formatAST(member.last_login_at)}
                            </TableCell>
                            <TableCell
                              className="text-right"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  size="sm"
                                  variant="outline"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditDialog(member);
                                  }}
                                  className="border-navy/20 text-navy font-body text-xs h-7 px-2"
                                  title="Edit member"
                                >
                                  <Pencil className="w-3 h-3 mr-1" />
                                  Edit
                                </Button>
                                <Button
                                  size="sm"
                                  variant="outline"
                                  disabled={isSelf}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    if (!isSelf) openRemoveDialog(member);
                                  }}
                                  className={`border-red-300 text-red-600 font-body text-xs h-7 px-2 ${
                                    isSelf
                                      ? 'opacity-40 cursor-not-allowed'
                                      : 'hover:bg-red-50'
                                  }`}
                                  title={
                                    isSelf
                                      ? "You can't remove yourself"
                                      : 'Remove member'
                                  }
                                >
                                  <Trash2 className="w-3 h-3 mr-1" />
                                  Remove
                                </Button>
                              </div>
                            </TableCell>
                          </TableRow>
                        );
                      })
                    )}
                  </TableBody>
                </Table>
              </div>
            </div>
          </>
        )}
      </main>

      {/* Invite Member Dialog */}
      <Dialog open={showInviteDialog} onOpenChange={setShowInviteDialog}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl">
              Invite Team Member
            </DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-4">
            <div>
              <label className="text-sm font-body font-medium text-navy block mb-1.5">
                Full Name
              </label>
              <Input
                value={inviteName}
                onChange={(e) => setInviteName(e.target.value)}
                placeholder="John Doe"
                className="border-navy/15 font-body"
              />
            </div>
            <div>
              <label className="text-sm font-body font-medium text-navy block mb-1.5">
                Email Address
              </label>
              <Input
                type="email"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                placeholder="john@company.com"
                className="border-navy/15 font-body"
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setShowInviteDialog(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleInviteMember}
              disabled={inviteSubmitting}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              {inviteSubmitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Mail className="w-4 h-4 mr-2" />
              )}
              {inviteSubmitting ? 'Sending…' : 'Send Invitation'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Individual Member Report — selection dialog. The admin picks one
          team member, then we call the per-member compliance endpoint and
          stream the PDF back via generateMemberComplianceReportPDF. */}
      <Dialog
        open={memberReportDialogOpen}
        onOpenChange={(open) => {
          setMemberReportDialogOpen(open);
          if (!open) setSelectedReportMemberId('');
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <UserCheck className="w-5 h-5 text-gold" />
              Individual Member Compliance Report
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-gray-500">
              Select a team member to generate their MOCI compliance report
              for this month.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-body font-medium text-navy block mb-1.5">
                Team Member
              </label>
              <Select
                value={selectedReportMemberId}
                onValueChange={(v) => setSelectedReportMemberId(v)}
              >
                <SelectTrigger className="border-navy/15 font-body text-navy">
                  <SelectValue placeholder="Select a team member…" />
                </SelectTrigger>
                <SelectContent className="bg-white">
                  {teamMembers.length === 0 ? (
                    <div className="px-3 py-2 text-sm font-body text-gray-400">
                      No team members available.
                    </div>
                  ) : (
                    teamMembers.map((m) => {
                      const display =
                        m.name || m.email || m.user_id.slice(0, 8);
                      const subtitle = m.email && m.name ? m.email : null;
                      return (
                        <SelectItem
                          key={m.user_id}
                          value={m.user_id}
                          className="font-body text-navy cursor-pointer focus:bg-gold/10"
                        >
                          <div className="flex flex-col">
                            <span className="text-sm font-semibold">
                              {display}
                            </span>
                            {subtitle && (
                              <span className="text-[11px] text-navy/60">
                                {subtitle}
                              </span>
                            )}
                          </div>
                        </SelectItem>
                      );
                    })
                  )}
                </SelectContent>
              </Select>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setMemberReportDialogOpen(false)}
              disabled={reportGenerating}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleDownloadMemberComplianceReport}
              disabled={reportGenerating || !selectedReportMemberId}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              {reportGenerating ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <FileDown className="w-4 h-4 mr-2" />
              )}
              {reportGenerating ? 'Generating…' : 'Generate Report'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Per-member invoice log dialog — two views:
          1) Client File group list (default)
          2) Drill-down: invoices under a selected Client File (Vendor | Invoice # | Date | MOCI Compliance | Status) */}
      <Dialog open={logOpen} onOpenChange={setLogOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[80vh] overflow-hidden flex flex-col">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <FileText className="w-5 h-5 text-gold" />
              {logSelectedGroup ? (
                <span className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setLogSelectedGroup(null)}
                    className="text-navy/60 hover:text-gold font-body text-sm"
                  >
                    ← Back
                  </button>
                  <span>
                    {logMemberName} — {logSelectedGroup.name}
                  </span>
                </span>
              ) : (
                <span>Invoice Log — {logMemberName}</span>
              )}
            </DialogTitle>
          </DialogHeader>
          <div className="flex-1 overflow-y-auto py-2">
            {logLoading ? (
              <div className="flex items-center justify-center py-12">
                <Loader2 className="w-6 h-6 animate-spin text-gold" />
              </div>
            ) : logRows.length === 0 ? (
              <p className="text-center py-12 font-body text-gray-400">
                This team member has not processed any invoices yet.
              </p>
            ) : !logSelectedGroup ? (
              // ── View 1: Group by Client File ──────────────────────────
              (() => {
                const groups = new Map<
                  number,
                  { id: number; name: string; count: number }
                >();
                for (const inv of logRows) {
                  const gid = inv.client_id ?? UNASSIGNED_CLIENT_ID;
                  const gname =
                    inv.client_name ||
                    (inv.client_id ? `Client #${inv.client_id}` : UNASSIGNED_CLIENT_NAME);
                  const existing = groups.get(gid);
                  if (existing) {
                    existing.count += 1;
                  } else {
                    groups.set(gid, { id: gid, name: gname, count: 1 });
                  }
                }
                const groupList = Array.from(groups.values()).sort((a, b) => {
                  // Real client files first, unassigned last; then by name.
                  if (a.id === UNASSIGNED_CLIENT_ID) return 1;
                  if (b.id === UNASSIGNED_CLIENT_ID) return -1;
                  return a.name.localeCompare(b.name);
                });
                return (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-navy/5">
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Client File
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs text-right">
                          Invoices
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {groupList.map((g, idx) => (
                        <TableRow
                          key={g.id}
                          className={`${idx % 2 === 1 ? 'bg-light-grey/60' : 'bg-white'} hover:bg-gold/5 cursor-pointer`}
                          onClick={() =>
                            setLogSelectedGroup({ id: g.id, name: g.name })
                          }
                        >
                          <TableCell className="font-body text-sm text-navy">
                            {g.name}
                          </TableCell>
                          <TableCell className="font-mono text-xs text-navy/70 text-right">
                            {g.count}
                          </TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                );
              })()
            ) : (
              // ── View 2: Drill-down into a selected group ──────────────
              (() => {
                const rows = logRows.filter(
                  (inv) =>
                    (inv.client_id ?? UNASSIGNED_CLIENT_ID) === logSelectedGroup.id,
                );
                if (rows.length === 0) {
                  return (
                    <p className="text-center py-12 font-body text-gray-400">
                      No invoices in this Client File.
                    </p>
                  );
                }
                return (
                  <Table>
                    <TableHeader>
                      <TableRow className="bg-navy/5">
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Vendor
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Invoice #
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Date
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Confidence Check
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          MOCI Compliance
                        </TableHead>
                        <TableHead className="font-body font-semibold text-navy text-xs">
                          Status
                        </TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {rows.map((inv, idx) => {
                        // MOCI compliance_score is stored on a 0–10 scale.
                        // Thresholds mirror services/compliance.py:
                        //   >= 8 green, 5–7 amber, < 5 red.
                        const moci = inv.compliance_score;
                        const mociColor =
                          moci == null
                            ? 'bg-gray-100 text-gray-500 border-gray-200'
                            : moci >= 8
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : moci >= 5
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200';

                        // AI extraction confidence is on a 0–100 scale.
                        // Thresholds mirror lib/confidence.ts:
                        //   >= 90 green, 70–89 amber, < 70 red.
                        const conf = inv.confidence_score;
                        const confColor =
                          conf == null
                            ? 'bg-gray-100 text-gray-500 border-gray-200'
                            : conf >= 90
                              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                              : conf >= 70
                                ? 'bg-amber-50 text-amber-700 border-amber-200'
                                : 'bg-red-50 text-red-700 border-red-200';
                        return (
                          <TableRow
                            key={inv.id}
                            className={`${idx % 2 === 1 ? 'bg-light-grey/60' : 'bg-white'} hover:bg-gold/5 cursor-pointer`}
                            onClick={() => {
                              setLogOpen(false);
                              navigate(`/invoice/${inv.id}`, {
                                state: {
                                  backTo: {
                                    path: '/firm-admin',
                                    reopenFirmLog: {
                                      memberId: logMemberId,
                                      memberName: logMemberName,
                                      group: logSelectedGroup,
                                    },
                                  },
                                },
                              });
                            }}
                          >
                            <TableCell className="font-body text-sm text-navy">
                              {inv.vendor_name || '—'}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-navy/70">
                              {inv.invoice_number || '—'}
                            </TableCell>
                            <TableCell className="font-mono text-xs text-navy/70">
                              {inv.invoice_date || '—'}
                            </TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border ${confColor}`}
                              >
                                {conf == null ? '—' : `${conf}%`}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border ${mociColor}`}
                              >
                                {moci == null ? '—' : `${moci}/10`}
                              </span>
                            </TableCell>
                            <TableCell>
                              <span
                                className={`inline-flex items-center px-2 py-0.5 text-[11px] font-body font-semibold border ${
                                  inv.status === 'completed'
                                    ? 'bg-gold/15 text-gold border-gold/30'
                                    : inv.status === 'processing'
                                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                                      : 'bg-gray-100 text-gray-600 border-gray-200'
                                }`}
                              >
                                {inv.status}
                              </span>
                            </TableCell>
                          </TableRow>
                        );
                      })}
                    </TableBody>
                  </Table>
                );
              })()
            )}
          </div>
          <DialogFooter>
            <div className="text-xs font-body text-gray-400 mr-auto">
              {logRows.length > 0
                ? logSelectedGroup
                  ? `${logRows.filter((inv) => (inv.client_id ?? UNASSIGNED_CLIENT_ID) === logSelectedGroup.id).length} invoice${
                      logRows.filter(
                        (inv) =>
                          (inv.client_id ?? UNASSIGNED_CLIENT_ID) ===
                          logSelectedGroup.id,
                      ).length === 1
                        ? ''
                        : 's'
                    } in this Client File`
                  : `${logRows.length} invoice${logRows.length === 1 ? '' : 's'} total`
                : ''}
            </div>
            <Button
              variant="outline"
              onClick={() => setLogOpen(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Edit Member Dialog */}
      <Dialog open={editOpen} onOpenChange={(open) => {
        setEditOpen(open);
        if (!open) setEditMember(null);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <Pencil className="w-5 h-5 text-gold" />
              Edit Team Member
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-gray-500">
              Update the display name for this team member.
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-sm font-body font-medium text-navy block mb-1.5">
                Email
              </label>
              <div className="font-body text-sm text-navy/70 px-3 py-2 bg-navy/5 border border-navy/10">
                {editMember?.email || '—'}
              </div>
            </div>
            <div>
              <label className="text-sm font-body font-medium text-navy block mb-1.5">
                Display Name
              </label>
              <Input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Full name"
                className="border-navy/15 font-body"
                autoFocus
              />
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setEditOpen(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleSaveEdit}
              disabled={editSubmitting}
              className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
            >
              {editSubmitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : null}
              {editSubmitting ? 'Saving…' : 'Save Changes'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Remove Member Confirm Dialog */}
      <Dialog open={removeOpen} onOpenChange={(open) => {
        setRemoveOpen(open);
        if (!open) setRemoveMember(null);
      }}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <AlertTriangle className="w-5 h-5 text-red-600" />
              Remove Team Member
            </DialogTitle>
            <DialogDescription className="font-body text-sm text-gray-500">
              This action will detach the user from your firm. Their historical
              invoices will remain in the system, but they will lose access to
              firm-wide data.
            </DialogDescription>
          </DialogHeader>
          <div className="py-2">
            <div className="p-4 bg-red-50 border border-red-200">
              <p className="font-body text-sm text-navy">
                Are you sure you want to remove{' '}
                <span className="font-semibold">
                  {removeMember?.name ||
                    removeMember?.email ||
                    'this team member'}
                </span>{' '}
                from the firm?
              </p>
            </div>
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setRemoveOpen(false)}
              className="border-navy/20 text-navy font-body font-semibold"
            >
              Cancel
            </Button>
            <Button
              onClick={handleConfirmRemove}
              disabled={removeSubmitting}
              className="bg-red-600 text-white font-body font-semibold hover:bg-red-700"
            >
              {removeSubmitting ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Trash2 className="w-4 h-4 mr-2" />
              )}
              {removeSubmitting ? 'Removing…' : 'Remove Member'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* First-time firm name onboarding — shown when the firm was just
          auto-provisioned with a placeholder name. Refreshes the dashboard
          once the admin saves so the new firm name propagates everywhere. */}
      <FirmOnboardingDialog
        open={onboardingOpen}
        initialName={onboardingInitialName}
        onSuccess={() => {
          setOnboardingOpen(false);
          fetchDashboard();
        }}
      />

      {/* XBRL Readiness Detail Dialog — firm-wide breakdown of clients
          whose Financial Statements completeness score meets the
          XBRL-ready threshold (FS score ≥ 80/100), grouped by client
          and by team member. Opened by clicking the "XBRL Readiness
          This Month" stat card. */}
      <Dialog open={xbrlDetailOpen} onOpenChange={setXbrlDetailOpen}>
        <DialogContent className="sm:max-w-3xl max-h-[85vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
              <FileDown className="w-5 h-5 text-gold" />
              XBRL Readiness Breakdown
            </DialogTitle>
            <DialogDescription className="font-body text-gray-500">
              Share of clients whose Financial Statements completeness
              meets the XBRL-ready threshold (FS score ≥ 80/100).
            </DialogDescription>
          </DialogHeader>

          {xbrlDetailLoading && !xbrlDetail ? (
            <div className="py-10 flex items-center justify-center text-navy/60">
              <Loader2 className="w-5 h-5 mr-2 animate-spin" />
              <span className="font-body">Loading breakdown…</span>
            </div>
          ) : xbrlDetail ? (
            <div className="space-y-6">
              {/* Firm-wide summary strip */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="bg-navy/5 p-4">
                  <div className="text-xs font-body text-gray-500">
                    Firm Readiness
                  </div>
                  <div className="text-2xl font-heading font-bold text-navy mt-1">
                    {xbrlDetail.readiness_pct == null
                      ? '—%'
                      : `${xbrlDetail.readiness_pct.toFixed(1)}%`}
                  </div>
                </div>
                <div className="bg-navy/5 p-4">
                  <div className="text-xs font-body text-gray-500">
                    Ready Clients
                  </div>
                  <div className="text-2xl font-heading font-bold text-navy mt-1">
                    {xbrlDetail.ready_count}
                  </div>
                </div>
                <div className="bg-navy/5 p-4">
                  <div className="text-xs font-body text-gray-500">
                    Total Clients
                  </div>
                  <div className="text-2xl font-heading font-bold text-navy mt-1">
                    {xbrlDetail.total_scored}
                  </div>
                </div>
              </div>

              {/* By Client — driven by Financial Statements completeness. */}
              <div>
                <h3 className="font-heading font-bold text-navy text-sm mb-2">
                  By Client
                </h3>
                {xbrlDetail.by_client.length === 0 ? (
                  <p className="font-body text-sm text-gray-500">
                    No client files yet.
                  </p>
                ) : (
                  <div className="border border-navy/10 overflow-hidden">
                    <table className="w-full text-sm font-body">
                      <thead className="bg-navy/5 text-navy">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">
                            Client
                          </th>
                          <th className="text-left px-3 py-2 font-semibold">
                            Owner
                          </th>
                          <th className="text-right px-3 py-2 font-semibold">
                            FS Score
                          </th>
                          <th className="text-right px-3 py-2 font-semibold">
                            Status
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {xbrlDetail.by_client.map((row) => (
                          <tr
                            key={row.client_id}
                            className="border-t border-navy/10"
                          >
                            <td className="px-3 py-2 text-navy">
                              {row.client_name}
                            </td>
                            <td className="px-3 py-2 text-gray-600">
                              {row.owner_name || '—'}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-navy">
                              {row.readiness_score}/100
                            </td>
                            <td className="px-3 py-2 text-right">
                              {row.is_ready ? (
                                <span className="inline-flex items-center px-2 py-0.5 text-xs font-semibold bg-green-100 text-green-700">
                                  Ready
                                </span>
                              ) : (
                                <span className="inline-flex items-center px-2 py-0.5 text-xs font-semibold bg-amber-100 text-amber-700">
                                  Not Ready
                                </span>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              {/* By Member — counts of total vs. ready clients per member. */}
              <div>
                <h3 className="font-heading font-bold text-navy text-sm mb-2">
                  By Team Member
                </h3>
                {xbrlDetail.by_member.length === 0 ? (
                  <p className="font-body text-sm text-gray-500">
                    No team members found.
                  </p>
                ) : (
                  <div className="border border-navy/10 overflow-hidden">
                    <table className="w-full text-sm font-body">
                      <thead className="bg-navy/5 text-navy">
                        <tr>
                          <th className="text-left px-3 py-2 font-semibold">
                            Member
                          </th>
                          <th className="text-right px-3 py-2 font-semibold">
                            Total Clients
                          </th>
                          <th className="text-right px-3 py-2 font-semibold">
                            Ready Clients
                          </th>
                          <th className="text-right px-3 py-2 font-semibold">
                            Readiness
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {xbrlDetail.by_member.map((row) => (
                          <tr
                            key={row.user_id}
                            className="border-t border-navy/10"
                          >
                            <td className="px-3 py-2 text-navy">{row.name}</td>
                            <td className="px-3 py-2 text-right">
                              {row.total_clients}
                            </td>
                            <td className="px-3 py-2 text-right">
                              {row.ready_clients}
                            </td>
                            <td className="px-3 py-2 text-right font-semibold text-navy">
                              {row.readiness_pct == null
                                ? '—'
                                : `${row.readiness_pct.toFixed(1)}%`}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>

              <div className="flex justify-end pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleDownloadXbrlReadinessReport}
                  disabled={reportGenerating}
                  className="border-navy/20 text-navy font-body font-semibold hover:bg-navy/5"
                >
                  {reportGenerating ? (
                    <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  ) : (
                    <FileDown className="w-4 h-4 mr-2" />
                  )}
                  Download PDF
                </Button>
              </div>
            </div>
          ) : (
            <p className="font-body text-sm text-gray-500 py-4">
              No data available.
            </p>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}