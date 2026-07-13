import { useState } from 'react';
import { Loader2, Building2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { client } from '@/lib/api';
import { toast } from 'sonner';
import { useI18n } from '@/contexts/I18nContext';

interface FirmOnboardingDialogProps {
  /** Controls dialog visibility. */
  open: boolean;
  /** Current firm name (pre-filled in the input when not a placeholder). */
  initialName?: string;
  /** Called once the admin successfully saves a new firm name. */
  onSuccess: (newName: string) => void;
}

/**
 * Modal shown to first-time firm admins so they can pick a real firm name
 * instead of the auto-provisioned placeholder ("My Firm" / "Jane's Firm").
 */
export default function FirmOnboardingDialog({
  open,
  initialName,
  onSuccess,
}: FirmOnboardingDialogProps) {
  const { t } = useI18n();
  const [name, setName] = useState(() => {
    const trimmed = (initialName || '').trim();
    if (!trimmed) return '';
    const lowered = trimmed.toLowerCase();
    if (lowered === 'my firm' || lowered.endsWith("'s firm")) return '';
    return trimmed;
  });
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(t('firm.enterNameError'));
      return;
    }
    if (trimmed.length > 255) {
      toast.error(t('firm.tooLong'));
      return;
    }
    setSubmitting(true);
    try {
      const resp = await client.apiCall.invoke({
        url: '/api/v1/firm-admin/firm',
        method: 'PATCH',
        data: { firm_name: trimmed },
      });
      const data = resp.data as { firm_name: string };
      toast.success(`${t('firm.renamed')} "${data.firm_name}"`, {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
      onSuccess(data.firm_name);
    } catch (err: unknown) {
      const msg =
        (err as { response?: { data?: { detail?: string } } })?.response?.data
          ?.detail || t('firm.saveError');
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next && !submitting) return;
      }}
    >
      <DialogContent
        className="sm:max-w-md"
        onEscapeKeyDown={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => e.preventDefault()}
      >
        <DialogHeader>
          <DialogTitle className="font-heading font-bold text-navy text-xl flex items-center gap-2">
            <Building2 className="w-5 h-5 text-gold" />
            {t('firm.welcomeTitle')}
          </DialogTitle>
          <DialogDescription className="font-body text-sm text-gray-500">
            {t('firm.welcomeDesc')}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-4 py-2">
          <div>
            <label className="text-sm font-body font-medium text-navy block mb-1.5">
              {t('firm.nameLabel')}
            </label>
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('firm.namePlaceholder')}
              className="border-navy/15 font-body"
              autoFocus
              maxLength={255}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !submitting) {
                  e.preventDefault();
                  handleSubmit();
                }
              }}
            />
            <p className="text-[11px] font-body text-gray-400 mt-1.5">
              {t('firm.changeLater')}
            </p>
          </div>
        </div>
        <DialogFooter>
          <Button
            onClick={handleSubmit}
            disabled={submitting || !name.trim()}
            className="bg-gold text-navy font-body font-semibold hover:bg-gold/90 w-full sm:w-auto"
          >
            {submitting ? (
              <Loader2 className="w-4 h-4 mr-2 animate-spin" />
            ) : null}
            {submitting ? t('firm.saving') : t('firm.continue')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}