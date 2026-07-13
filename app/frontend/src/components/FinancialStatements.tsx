// Temporary placeholder to restore build.
export type FinancialStatementsSubTab =
  | "entity"
  | "income"
  | "balance"
  | "cashflows"
  | "equity"
  | "notes"
  | "generate";

interface Props {
  clientId: number;
  clientName: string;
  invoices: unknown[];
  totals: { credit_total: number; debit_total: number };
  activeSubTab?: FinancialStatementsSubTab;
}

export default function FinancialStatements(_p: Props) {
  return (
    <div className="bg-white p-8 premium-shadow font-body text-navy">
      Financial Statements module is being rebuilt. Please check back shortly.
    </div>
  );
}
