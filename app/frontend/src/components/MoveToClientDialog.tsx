import { useEffect, useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import {
  listClientFiles,
  moveInvoiceToClient,
  type ClientFileStats,
} from '@/lib/clientFilesApi';
import { useI18n } from '@/contexts/I18nContext';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  invoiceId: number | null;
  currentClientId: number | null;
  onMoved: () => void;
}

const UNASSIGNED = '__unassigned__';

export default function MoveToClientDialog({
  open,
  onOpenChange,
  invoiceId,
  currentClientId,
  onMoved,
}: Props) {
  const { t } = useI18n();
  const [clients, setClients] = useState<ClientFileStats[]>([]);
  const [loading, setLoading] = useState(false);
  const [target, setTarget] = useState<string>(UNASSIGNED);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setTarget(currentClientId != null ? String(currentClientId) : UNASSIGNED);
    let cancelled = false;
    (async () => {
      setLoading(true);
      try {
        const items = await listClientFiles();
        if (!cancelled) setClients(items);
      } catch (err) {
        console.error(err);
        toast.error(t('moveDialog.loadClientsError'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [open, currentClientId, t]);

  const handleSave = async () => {
    if (invoiceId == null) return;
    const newClientId = target === UNASSIGNED ? null : Number(target);
    if (newClientId === currentClientId) {
      onOpenChange(false);
      return;
    }
    setSaving(true);
    try {
      await moveInvoiceToClient(invoiceId, newClientId);
      toast.success(
        newClientId == null
          ? t('moveDialog.movedUnassigned')
          : `${t('moveDialog.moved')} · ${
              clients.find((c) => c.id === newClientId)?.name || ''
            }`
      );
      onOpenChange(false);
      onMoved();
    } catch (err) {
      console.error(err);
      toast.error(t('moveDialog.moveError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !saving && onOpenChange(v)}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-navy">
            {t('moveDialog.moveInvoice')}
          </DialogTitle>
          <DialogDescription className="font-body text-gray-500">
            {t('moveDialog.chooseHelp')}
          </DialogDescription>
        </DialogHeader>

        <div className="py-2">
          {loading ? (
            <div className="flex items-center gap-2 text-sm font-body text-gray-500">
              <Loader2 className="w-4 h-4 animate-spin" />
              {t('common.loading')}
            </div>
          ) : (
            <Select value={target} onValueChange={setTarget} disabled={saving}>
              <SelectTrigger className="font-body">
                <SelectValue placeholder={t('moveDialog.selectPlaceholder')} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={UNASSIGNED}>
                  {t('moveDialog.unassigned')}
                </SelectItem>
                {clients.map((c) => (
                  <SelectItem key={c.id} value={String(c.id)}>
                    {c.name} · {c.invoice_count}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </div>

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={saving}
            className="font-body"
          >
            {t('common.cancel')}
          </Button>
          <Button
            onClick={handleSave}
            disabled={saving || loading}
            className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('firm.saving')}
              </>
            ) : (
              t('moveDialog.moveInvoice')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}