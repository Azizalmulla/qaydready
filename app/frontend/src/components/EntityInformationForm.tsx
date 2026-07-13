/**
 * EntityInformationForm — 6-field IFRS reporting entity info form used
 * as the default tab on the client file page.
 *
 * Six fields (all required for a QAYD-ready filing):
 *   1. Reporting entity name
 *   2. CR number
 *   3. Audit firm name
 *   4. Auditor name
 *   5. Fiscal year start date
 *   6. Fiscal year end date
 *
 * The form persists via the existing `/api/v1/client-files/{id}/xbrl-
 * entity-info` PUT endpoint (see `xbrlEntityInfoApi.ts`). No new
 * backend routes or schema changes are needed — this is a pure UI
 * relocation of the entity block that used to live inside the Generate
 * XBRL tab.
 */
import { useEffect, useState } from 'react';
import { CheckCircle2, Circle, Loader2, Save } from 'lucide-react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useI18n } from '@/contexts/I18nContext';
import {
  getXbrlEntityInfo,
  upsertXbrlEntityInfo,
  type XbrlEntityInfoRecord,
} from '@/lib/xbrlEntityInfoApi';
import {
  ENTITY_REQUIRED_FIELDS,
  isEntityFieldFilled,
} from '@/lib/clientReadiness';

interface EntityInformationFormProps {
  clientId: number;
  /** Pre-fill the reporting entity name when nothing is saved yet. */
  clientName: string;
  /** Bumped after each successful save so parent widgets can refetch. */
  onSaved?: () => void;
}

type EntityState = {
  reporting_entity_name: string;
  commercial_registration_number: string;
  audit_firm_name: string;
  auditor_name: string;
  fiscal_year_start_date: string;
  fiscal_year_end_date: string;
};

const EMPTY: EntityState = {
  reporting_entity_name: '',
  commercial_registration_number: '',
  audit_firm_name: '',
  auditor_name: '',
  fiscal_year_start_date: '',
  fiscal_year_end_date: '',
};

export default function EntityInformationForm({
  clientId,
  clientName,
  onSaved,
}: EntityInformationFormProps) {
  const { t } = useI18n();
  const [values, setValues] = useState<EntityState>(EMPTY);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        setLoading(true);
        const row = await getXbrlEntityInfo(clientId);
        if (cancelled) return;
        if (row) {
          setValues({
            reporting_entity_name:
              row.reporting_entity_name || clientName || '',
            commercial_registration_number:
              row.commercial_registration_number || '',
            audit_firm_name: row.audit_firm_name || '',
            auditor_name: row.auditor_name || '',
            fiscal_year_start_date: row.fiscal_year_start_date || '',
            fiscal_year_end_date: row.fiscal_year_end_date || '',
          });
        } else {
          setValues({ ...EMPTY, reporting_entity_name: clientName || '' });
        }
      } catch (err) {
        console.error('Failed to load entity info', err);
        toast.error(t('xbrl.entity.loadFailed'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [clientId, clientName, t]);

  const handleField = <K extends keyof EntityState>(
    key: K,
    v: EntityState[K]
  ) => setValues((prev) => ({ ...prev, [key]: v }));

  const handleSave = async () => {
    setSaving(true);
    try {
      await upsertXbrlEntityInfo(clientId, {
        reporting_entity_name: values.reporting_entity_name,
        commercial_registration_number: values.commercial_registration_number,
        audit_firm_name: values.audit_firm_name,
        auditor_name: values.auditor_name,
        fiscal_year_start_date: values.fiscal_year_start_date,
        fiscal_year_end_date: values.fiscal_year_end_date,
      });
      toast.success(t('xbrl.entity.saved'), {
        style: {
          background: '#065f46',
          color: '#ffffff',
          border: '1px solid #059669',
        },
      });
      onSaved?.();
    } catch (err) {
      console.error('Failed to save entity info', err);
      toast.error(t('xbrl.entity.saveFailed'));
    } finally {
      setSaving(false);
    }
  };

  const filledCount = ENTITY_REQUIRED_FIELDS.filter((k) =>
    isEntityFieldFilled(
      values as unknown as Partial<XbrlEntityInfoRecord>,
      k
    )
  ).length;
  const total = ENTITY_REQUIRED_FIELDS.length;
  const isComplete = filledCount === total;

  if (loading) {
    return (
      <div className="bg-white p-12 premium-shadow flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-gold mr-3" />
        <span className="font-body text-navy">{t('common.loading')}</span>
      </div>
    );
  }

  return (
    <div className="bg-white premium-shadow p-6 sm:p-7">
      <div className="flex items-start justify-between gap-4 mb-6 flex-wrap">
        <div>
          <h2 className="text-2xl font-heading font-bold text-navy">
            {t('entity.title')}
          </h2>
          <p className="text-sm font-body text-gray-500 mt-1">
            {t('entity.subtitle')}
          </p>
        </div>
        <span
          className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-body font-bold uppercase tracking-wider border ${
            isComplete
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : 'bg-amber-50 text-amber-700 border-amber-200'
          }`}
        >
          {filledCount}/{total}
        </span>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-5">
        <Field
          label={t('entity.reportingName')}
          value={values.reporting_entity_name}
          onChange={(v) => handleField('reporting_entity_name', v)}
          filled={values.reporting_entity_name.trim().length > 0}
        />
        <Field
          label={t('entity.cr')}
          value={values.commercial_registration_number}
          onChange={(v) => handleField('commercial_registration_number', v)}
          filled={values.commercial_registration_number.trim().length > 0}
        />
        <Field
          label={t('entity.auditFirm')}
          value={values.audit_firm_name}
          onChange={(v) => handleField('audit_firm_name', v)}
          filled={values.audit_firm_name.trim().length > 0}
        />
        <Field
          label={t('entity.auditor')}
          value={values.auditor_name}
          onChange={(v) => handleField('auditor_name', v)}
          filled={values.auditor_name.trim().length > 0}
        />
        <Field
          label={t('entity.fyStart')}
          type="date"
          value={values.fiscal_year_start_date}
          onChange={(v) => handleField('fiscal_year_start_date', v)}
          filled={values.fiscal_year_start_date.trim().length > 0}
        />
        <Field
          label={t('entity.fyEnd')}
          type="date"
          value={values.fiscal_year_end_date}
          onChange={(v) => handleField('fiscal_year_end_date', v)}
          filled={values.fiscal_year_end_date.trim().length > 0}
        />
      </div>

      <div className="flex justify-end mt-8">
        <Button
          onClick={handleSave}
          disabled={saving}
          className="bg-gold text-navy hover:bg-gold/90 font-body font-semibold"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : (
            <Save className="w-4 h-4 mr-2" />
          )}
          {t('entity.save')}
        </Button>
      </div>
    </div>
  );
}

function Field({
  label,
  value,
  onChange,
  type = 'text',
  filled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: 'text' | 'date';
  filled: boolean;
}) {
  return (
    <label className="block">
      <span className="flex items-center gap-1.5 text-xs font-body font-semibold text-navy/70 uppercase tracking-wider mb-1.5">
        {filled ? (
          <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
        ) : (
          <Circle className="w-3.5 h-3.5 text-gray-300" />
        )}
        {label}
      </span>
      <Input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="bg-white border-navy/15 font-body focus:border-gold focus:ring-gold"
      />
    </label>
  );
}