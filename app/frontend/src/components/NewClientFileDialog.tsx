import { useState } from 'react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Button } from '@/components/ui/button';
import { Loader2 } from 'lucide-react';
import { toast } from 'sonner';
import { createClientFile } from '@/lib/clientFilesApi';
import { useI18n } from '@/contexts/I18nContext';

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (id: number) => void;
}

export default function NewClientFileDialog({
  open,
  onOpenChange,
  onCreated,
}: Props) {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setName('');
    setNotes('');
  };

  const handleSave = async () => {
    const trimmed = name.trim();
    if (!trimmed) {
      toast.error(t('newClient.nameRequired'));
      return;
    }
    setSaving(true);
    try {
      const created = await createClientFile(trimmed, notes.trim() || undefined);
      toast.success(`${t('newClient.created')} "${created.name}"`);
      reset();
      onOpenChange(false);
      onCreated(created.id);
    } catch (err) {
      console.error('Create client failed', err);
      toast.error(t('newClient.createError'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(v) => {
        if (!saving) onOpenChange(v);
      }}
    >
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle className="font-heading text-navy">
            {t('newClient.title')}
          </DialogTitle>
          <DialogDescription className="font-body text-gray-500">
            {t('newClient.description')}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-2">
          <div>
            <Label htmlFor="client-name" className="font-body font-semibold text-navy">
              {t('newClient.nameLabel')}
            </Label>
            <Input
              id="client-name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('newClient.namePlaceholder')}
              className="mt-1.5 font-body"
              disabled={saving}
              autoFocus
            />
          </div>
          <div>
            <Label htmlFor="client-notes" className="font-body font-semibold text-navy">
              {t('newClient.notesLabel')}
            </Label>
            <Input
              id="client-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t('newClient.notesPlaceholder')}
              className="mt-1.5 font-body"
              disabled={saving}
            />
          </div>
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
            disabled={saving || !name.trim()}
            className="bg-gold text-navy font-body font-semibold hover:bg-gold/90"
          >
            {saving ? (
              <>
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                {t('newClient.creating')}
              </>
            ) : (
              t('newClient.create')
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}