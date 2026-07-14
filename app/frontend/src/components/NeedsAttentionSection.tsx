/**
 * NeedsAttentionSection — the lower-half dashboard block that lists
 * every field still missing across the accountant's client files.
 *
 * Layout mirrors the visual style of the old invoice table so the
 * dashboard feels familiar: navy header row, white body rows, clear
 * column separation, gold `Open →` action link that deep-links into
 * ClientDetail with `?tab=...` so the accountant lands on the exact
 * tab that owns the missing field.
 *
 * When every client file is at 18/18 we show a single celebratory
 * line with a green check icon instead of an empty table.
 */
import { useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { useI18n } from '@/contexts/I18nContext';
import type { ClientReadinessRow } from '@/lib/allClientsReadiness';

interface Props {
  rows: ClientReadinessRow[];
}

export default function NeedsAttentionSection({ rows }: Props) {
  const { t } = useI18n();
  const navigate = useNavigate();

  // Flatten (client × missing field) into table rows, dropping any
  // client file that is already at 18/18.
  const flatRows = rows.flatMap((r) =>
    r.missing.map((m) => ({
      clientId: r.client.id,
      clientName: r.client.name,
      section: t(m.sectionLabelKey),
      field: t(m.fieldLabelKey),
      tab: m.tab,
    }))
  );

  return (
    <section className="mb-8">
      <div className="mb-4">
        <h2 className="text-xl font-heading font-bold text-navy">
          {t('dashboard.needsAttention.title')}
        </h2>
        <p className="font-body text-sm text-gray-500 mt-0.5">
          {t('dashboard.needsAttention.subtitle')}
        </p>
      </div>

      {flatRows.length === 0 ? (
        <div className="bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] px-6 py-10 text-center">
          <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto mb-3" />
          <p className="font-body font-semibold text-navy">
            {t('dashboard.needsAttention.allReady')}
          </p>
        </div>
      ) : (
        <div className="bg-white rounded-md shadow-[0_2px_8px_rgba(27,42,74,0.06)] overflow-hidden">
          <table className="w-full">
            <thead>
              <tr className="bg-navy text-white text-left text-[11px] font-body uppercase tracking-[0.12em]">
                <th className="px-6 py-3 font-semibold">
                  {t('dashboard.needsAttention.col.client')}
                </th>
                <th className="px-6 py-3 font-semibold">
                  {t('dashboard.needsAttention.col.section')}
                </th>
                <th className="px-6 py-3 font-semibold">
                  {t('dashboard.needsAttention.col.missing')}
                </th>
                <th className="px-6 py-3 font-semibold text-right">
                  {t('dashboard.needsAttention.col.action')}
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-navy/5">
              {flatRows.map((r, i) => (
                <tr
                  key={`${r.clientId}-${r.section}-${r.field}-${i}`}
                  className="hover:bg-navy/[0.02] transition-colors"
                >
                  <td className="px-6 py-3.5 font-body text-navy font-semibold whitespace-nowrap">
                    {r.clientName}
                  </td>
                  <td className="px-6 py-3.5 font-body text-navy/70 whitespace-nowrap">
                    {r.section}
                  </td>
                  <td className="px-6 py-3.5 font-body text-navy/70">
                    {r.field}
                  </td>
                  <td className="px-6 py-3.5 text-right">
                    <button
                      type="button"
                      onClick={() =>
                        navigate(`/clients/${r.clientId}?tab=${r.tab}`)
                      }
                      className="inline-flex items-center gap-1 text-sm font-body font-semibold text-gold hover:gap-2 transition-all"
                    >
                      {t('dashboard.needsAttention.open')}
                      <ArrowRight className="w-4 h-4 rtl-mirror" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}