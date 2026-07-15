import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  ReactNode,
} from 'react';

/**
 * Lightweight i18n context for the whole product.
 *
 * - Two supported languages: English (en) and Arabic (ar).
 * - Default language is English; selection persists in localStorage.
 * - When Arabic is active: sets dir="rtl" on <html>, adds a class so our
 *   global CSS can opt into Cairo for Arabic text, and triggers a re-render
 *   so every consumer sees the right copy without a page reload.
 * - Icons that represent direction (chevrons / arrows) are mirrored via the
 *   `.rtl-mirror` global class defined in `index.css`.
 *
 * Usage:
 *   const { t, lang, setLang } = useI18n();
 *   <h1>{t('dashboard.title')}</h1>
 */

export type Lang = 'en' | 'ar';

type Dict = Record<string, string>;

interface I18nContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, fallback?: string) => string;
  isRTL: boolean;
}

const I18nContext = createContext<I18nContextValue | null>(null);

const STORAGE_KEY = 'qaydready.lang';

/** English dictionary — acts as the canonical keys + fallback copy. */
const EN: Dict = {
  // ===================================================================
  // Header / nav
  // ===================================================================
  'nav.howItWorks': 'How It Works',
  'nav.features': 'Features',
  'nav.pricing': 'Pricing',
  'nav.forFirms': 'For Firms',
  'nav.demo': 'Demo',
  'nav.dashboard': 'My Dashboard',
  'nav.firmAdmin': 'Firm Admin',
  'nav.platformAdmin': 'Platform Admin',
  'nav.signOut': 'Sign Out',
  'nav.signIn': 'Sign In',
  'nav.login': 'Login',
  'nav.signUp': 'Sign Up',

  // ===================================================================
  // LANDING — Section 2: Hero
  // ===================================================================
  'hero.eyebrow': 'QAYD / XBRL FILING PREPARATION',
  'hero.headline1': 'Every Kuwait Company',
  'hero.headline2': 'Files XBRL by 2027.',
  'hero.headline3': 'Be Ready.',
  'hero.subtext':
    'QaydReady turns the financial statements you already prepare into Qayd-ready XBRL files. Every required field checked before export — for accountant review, before submission.',
  'hero.ctaPrimary': 'See the Demo',
  'hero.ctaSecondary': 'Talk to Us About Your Firm',

  // Hero card — 18/18 fields readiness (no /100 anywhere)
  'heroCard.header': 'Generate XBRL Filing',
  'heroCard.qaydReady': 'QAYD READY',
  'heroCard.readinessLabel': 'Readiness Summary',
  'heroCard.fieldsLabel': 'required fields',
  'heroCard.entity': 'Entity Information',
  'heroCard.income': 'Income Statement',
  'heroCard.balance': 'Balance Sheet',
  'heroCard.cashflows': 'Cash Flows',
  'heroCard.notes': 'Notes',
  'heroCard.button': 'Generate XBRL File',

  // ===================================================================
  // LANDING — Section 3: The Deadline
  // ===================================================================
  'deadline.big1': '1 January 2027',
  'deadline.small1':
    'XBRL filing becomes mandatory for every Kuwait entity.',
  'deadline.big2': 'All Entities',
  'deadline.small2':
    'No exceptions — every registered legal entity in Kuwait must file.',
  'deadline.big3': '18 Fields',
  'deadline.small3':
    'Required per filing. QaydReady tracks every one.',

  // ===================================================================
  // LANDING — Section 4: How It Works (4 steps)
  // ===================================================================
  'how.heading': 'How It Works',
  'how.subtitle':
    'Four steps from financial data to a Qayd-ready XBRL file.',
  'how.step1Title': 'Create a Client File',
  'how.step1Body':
    'Set up a workspace for each entity you file for. Entity name, CR number, auditor details, fiscal year.',
  'how.step2Title': 'Enter the Financials',
  'how.step2Body':
    'Upload a trial balance or enter figures directly across Income Statement, Balance Sheet, Cash Flows, Equity, and Notes.',
  'how.step3Title': 'Review Readiness',
  'how.step3Body':
    'Every client file is scored against the 18 required fields. Missing data is flagged before you file, not after.',
  'how.step4Title': 'Generate the XBRL File',
  'how.step4Body':
    'At 18/18, export a complete IFRS-tagged XBRL instance document, ready to upload to the Qayd portal.',
  'how.checkTitle': 'Nothing Leaves Without a Check',
  'how.checkBody':
    "Every file is validated against all 18 required Qayd fields before export. If anything is missing, QaydReady tells you exactly what — and the XBRL file stays locked until it's complete.",

  // ===================================================================
  // LANDING — Section 5: Features (5 cards)
  // ===================================================================
  'features.heading': 'Built for the Filing Season',
  'features.subtitle':
    'Designed around how Kuwait accounting firms actually work.',
  'features.workspacesTitle': 'Client File Workspaces',
  'features.workspacesBody':
    'One workspace per client entity. Manage every filing in your firm from a single dashboard.',
  'features.readinessTitle': '18-Point Readiness Check',
  'features.readinessBody':
    'Every required Qayd field, tracked in real time. QAYD READY badge only at 18/18.',
  'features.xbrlTitle': 'IFRS-Tagged XBRL Export',
  'features.xbrlBody':
    'Generates a complete XBRL instance document with correct IFRS taxonomy tags, KWD units, and period contexts.',
  'features.adminTitle': 'Firm Admin Dashboard',
  'features.adminBody':
    'See XBRL readiness across every client file and every team member. Know exactly where your filing season stands.',
  'features.bilingualTitle': 'Arabic and English',
  'features.bilingualBody':
    'Full bilingual interface with complete right-to-left support. Built in Kuwait, for Kuwait.',

  // ===================================================================
  // LANDING — Section 6: Who It's For (2 cards)
  // ===================================================================
  'audience.heading': 'Two Ways to Use QaydReady',
  'audience.firm.eyebrow': 'PRIMARY',
  'audience.firm.title': 'For Accounting Firms',
  'audience.firm.body':
    'Take the financial statements you already prepare — income statement, balance sheet, cash flows, equity, and notes — and turn them into a Qayd-ready XBRL file for every client you file for. Every file is checked against all 18 required fields before it leaves your firm, so you know it is complete before you submit it.',
  'audience.firm.b1': 'Financial statements in, XBRL file out',
  'audience.firm.b2': 'Every client entity in one workspace',
  'audience.firm.b3': '18-point completeness check on every file',
  'audience.firm.b4': 'Firm-wide readiness dashboard',
  'audience.firm.b5': 'Unlimited team members',
  'audience.firm.cta': 'Book a Conversation',
  'audience.single.eyebrow': 'DIRECT FILER',
  'audience.single.title': 'For Companies Filing Directly',
  'audience.single.body':
    'Enter your audited financial statements and QaydReady converts them into a Qayd-ready XBRL file — with the same completeness check applied before you download it.',
  'audience.single.b1': 'Financial statements in, XBRL file out',
  'audience.single.b2': 'Single entity workspace',
  'audience.single.b3': 'Same 18-point completeness check',
  'audience.single.cta': 'Prepare a Single Filing',

  // ===================================================================
  // LANDING — Section 7: Pricing
  // ===================================================================
  'pricing.heading': 'Pricing',
  'pricing.subtitle':
    'Priced per client file. No platform fee. Unlimited users.',
  'pricing.firm.eyebrow': 'FOR ACCOUNTING FIRMS',
  'pricing.firm.title': 'Firm Plan',
  'pricing.firm.line1':
    'Annual pricing, per client file. Unlimited users. No platform fee.',
  'pricing.firm.line2':
    'Founding partner pricing is available for a limited number of firms for the first filing season.',
  'pricing.firm.cta': 'Request Firm Pricing',
  'pricing.single.eyebrow': 'SINGLE FILING',
  'pricing.single.title': 'Single Filing',
  'pricing.single.b1': 'One entity. One fiscal year.',
  'pricing.single.b2': 'Full 18-point readiness check.',
  'pricing.single.b3': 'XBRL file download.',
  'pricing.single.launchNote': 'Pricing announced at launch.',
  'pricing.single.cta': 'Coming Soon',

  // ===================================================================
  // LANDING — Section 8: Disclaimer
  // ===================================================================
  'disclaimer.text':
    'QaydReady is an independent software tool. It is not affiliated with, endorsed by, or approved by the Ministry of Commerce and Industry or any government authority. QaydReady prepares files for review and submission. Final responsibility for the accuracy and filing of financial statements remains with the accountant and the reporting entity.',

  // ===================================================================
  // LANDING — Section 9: Contact + Footer
  // ===================================================================
  'contact.eyebrow': 'GET IN TOUCH',
  'contact.heading': 'Get in Touch',
  'contact.subtitle':
    "Interested in QaydReady for your firm? Send us a message and we'll reach out.",
  'contact.fullName': 'Full Name',
  'contact.firmName': 'Firm / Company Name',
  'contact.email': 'Email Address',
  'contact.phone': 'Phone Number',
  'contact.clientFiles': 'Number of client files you file for (optional)',
  'contact.message': 'Message',
  'contact.send': 'Send Message',
  'contact.messageSent': '\u2713 Message Sent',
  'contact.routeTo': 'Submissions are routed to',

  'footer.copyright': '\u00a9 2026 QaydReady. All rights reserved.',

  // ===================================================================
  // AUTHENTICATED APP — Dashboard, invoices, XBRL, etc. (unchanged)
  // ===================================================================
  'dashboard.title': 'Dashboard',
  'dashboard.subtitle': 'Organize your client files and prepare Qayd filings',
  'dashboard.uploadInvoice': 'Import Financial Data',
  'clientDetail.backToDashboard': 'Back to Dashboard',
  'clientDetail.dropTitle': 'Drag & drop invoices for {clientName}',
  'clientDetail.dropTitleFallback': 'Drag & drop invoices for this client',
  'clientDetail.dropSubtitle':
    'Uploaded invoices will be assigned directly to this client file.',
  'clientDetail.searchPlaceholder':
    'Search by vendor, buyer, invoice number, category, CR number...',
  'clientDetail.stat.invoices': 'Invoices',
  'clientDetail.stat.credit': 'Credit',
  'clientDetail.stat.debit': 'Debit',
  'clientDetail.stat.net': 'Net',
  'dashboard.refresh': 'Refresh',
  'dashboard.export': 'Export',
  'dashboard.loadInvoicesError': 'Failed to load invoices',
  'dashboard.invoiceSaved': 'Invoice saved successfully',
  'dashboard.noInvoicesToExport': 'No invoices to export',
  'dashboard.invoiceDeleted': 'Invoice deleted',
  'dashboard.deleteInvoiceError': 'Failed to delete invoice',
  'dashboard.exportedCSV': 'Exported {count} invoice(s) as CSV',
  'dashboard.exportedExcel': 'Exported {count} invoice(s) as Excel',
  'dashboard.sheetName': 'Unassigned Invoices',
  'dashboard.processing': 'Processing...',
  'dashboard.crunching': 'Crunching the numbers...',
  'dashboard.statusDone': 'Done',
  'dashboard.statusFailed': 'Failed',
  'dashboard.statusWaiting': 'Waiting',
  'dashboard.noSearchResults': 'No invoices match your search.',
  'dashboard.noUnassigned':
    'No unassigned invoices. Uploaded files will appear here until you move them into a client file.',
  'export.invoiceDate': 'Invoice Date',
  'export.vendorName': 'Vendor Name',
  'export.crNumber': 'CR Number',
  'export.buyerName': 'Buyer Name',
  'export.invoiceNumber': 'Invoice Number',
  'export.category': 'Category',
  'export.confidencePct': 'Confidence %',
  'export.mociCompliance': 'MOCI Compliance',
  'export.status': 'Status',
  'export.notes': 'Notes',
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.close': 'Close',
  'common.viewDetails': 'View details',
  'common.more': 'More',
  'common.loading': 'Loading...',
  'clientFiles.reopenQuestion': 'Reopen this client file?',
  'clientFiles.markCompleteQuestion': 'Mark this client file as complete?',
  'clientFiles.reopen': 'Reopen',
  'moveDialog.loadClientsError': 'Failed to load client files',
  'moveDialog.movedUnassigned': 'Invoice moved to Unassigned',
  'moveDialog.moved': 'Invoice moved',
  'moveDialog.moveError': 'Failed to move invoice',
  'moveDialog.chooseHelp':
    'Choose a client file for this invoice. Select "Unassigned" to remove it from any client file.',
  'moveDialog.selectPlaceholder': 'Select a client file',
  'moveDialog.unassigned': 'Unassigned',
  'moveDialog.moveInvoice': 'Move Invoice',
  'firm.enterNameError': 'Please enter a firm name',
  'firm.saveError': 'Failed to save firm name',
  'firm.tooLong': 'Firm name must be 255 characters or fewer',
  'firm.renamed': 'Firm renamed to',
  'firm.description':
    "Enter your firm's name. This will appear on compliance reports, invoices, and exports.",
  'firm.saving': 'Saving\u2026',
  'firm.continue': 'Continue to Dashboard',
  'firm.welcomeTitle': "Welcome! Let's set up your firm",
  'firm.welcomeDesc':
    "Enter your firm's name. This will appear on compliance reports, invoices, and team invitations.",
  'firm.nameLabel': 'Firm Name',
  'firm.namePlaceholder': 'e.g. Al-Kuwait Audit Partners',
  'firm.changeLater': 'You can change this later from Firm Settings.',
  'newClient.nameRequired': 'Client name is required',
  'newClient.created': 'Client file created',
  'newClient.createError': 'Failed to create client file',
  'newClient.title': 'New Client File',
  'newClient.description':
    'Create a new client file to group invoices. You can rename or delete it later.',
  'newClient.nameLabel': 'Client Name',
  'newClient.namePlaceholder': 'e.g. ABC Trading Co.',
  'newClient.notesLabel': 'Notes (optional)',
  'newClient.notesPlaceholder': 'Short description or reference',
  'newClient.create': 'Create Client File',
  'newClient.creating': 'Creating\u2026',
  'usage.clientFileAllowance': 'Client File Allowance',
  'usage.annualPlan': 'Annual plan',
  'usage.clientFiles': 'client files',
  'usage.remaining': 'client files remaining',
  'usage.atLimit':
    'You have used all client files in your plan. Contact support to add more.',
  'net.positive': 'positive',
  'net.negative': 'negative',
  'net.zero': 'zero',
  'clientFiles.heading': 'Client Files',
  'clientFiles.subtitle':
    'Drag cards to reorder. Click a card to open its workspace.',
  'clientFiles.newClientFile': 'New Client File',
  'clientFiles.credit': 'CREDIT',
  'clientFiles.debit': 'DEBIT',
  'clientFiles.net': 'NET',
  'clientFiles.markComplete': 'Mark Complete',
  'clientFiles.markIncomplete': 'Mark Incomplete',
  'clientFiles.completeBadge': 'COMPLETE',
  'drop.dragDrop': 'Drag & drop invoices here',
  'drop.fileTypes': 'PDF, JPG, or PNG \u2014 up to 10 MB per file',
  'unassigned.heading': 'Unassigned Invoices',
  'unassigned.subtitle': 'Invoices not yet moved into a client file',
  'unassigned.searchPlaceholder':
    'Search by vendor, buyer, invoice #, category, or CR',
  'status.completed': 'completed',
  'status.pending': 'pending',
  'status.processing': 'processing',
  'table.vendor': 'Vendor',
  'table.invoiceNumber': 'Invoice #',
  'table.date': 'Date',
  'table.category': 'Category',
  'table.confidenceCheck': 'Confidence Check',
  'table.mociCompliance': 'MOCI Compliance',
  'table.status': 'Status',
  'table.actions': 'Actions',
  'clientFiles.invoicesCount': 'invoices',
  'clientFiles.invoiceCount': 'invoice',
  'clientFiles.emptyTitle': 'No client files yet',
  'clientFiles.emptyBody':
    'Create your first client file to start grouping invoices by customer.',
  'clientFiles.loadError': 'Failed to load client files',
  'clientFiles.orderSaveError': 'Could not save new order',
  'clientFiles.toggleError': 'Could not update completion state',
  'clientFiles.toastMarked': 'Marked "{name}" as complete',
  'clientFiles.toastReopened': 'Reopened "{name}"',
  'invDetail.title': 'Invoice Details',
  'invDetail.back': 'Back to Invoices',
  'invDetail.edit': 'Edit',
  'invDetail.save': 'Save',
  'invDetail.cancel': 'Cancel',
  'invDetail.viewOriginal': 'View Original',
  'invDetail.reExtract': 'Re-Extract',
  'invDetail.exportInvoice': 'Export Invoice',
  'invDetail.confidenceScore': 'CONFIDENCE SCORE',
  'invDetail.mociScore': 'MOCI SCORE',
  'invDetail.status': 'STATUS',
  'invDetail.invoiceDate': 'INVOICE DATE',
  'invDetail.extractedFields': 'Extracted Fields',
  'invDetail.section.vendor': 'VENDOR',
  'invDetail.section.buyer': 'BUYER',
  'invDetail.section.invoice': 'INVOICE',
  'invDetail.section.financial': 'FINANCIAL',
  'invDetail.section.category': 'CATEGORY',
  'invDetail.field.vendorName': 'Vendor Name',
  'invDetail.field.vendorAddress': 'Vendor Address',
  'invDetail.field.crNumber': 'CR Number',
  'invDetail.field.vendorContact': 'Vendor Contact',
  'invDetail.field.buyerName': 'Buyer Name',
  'invDetail.field.buyerAddress': 'Buyer Address',
  'invDetail.field.invoiceNumber': 'Invoice Number',
  'invDetail.field.poNumber': 'PO Number',
  'invDetail.field.invoiceDate': 'Invoice Date',
  'invDetail.field.dueDate': 'Due Date',
  'invDetail.field.paymentTerms': 'Payment Terms',
  'invDetail.field.currency': 'Currency',
  'invDetail.field.subtotal': 'Subtotal',
  'invDetail.field.totalAmount': 'Total Amount',
  'invDetail.field.debitCredit': 'Debit/Credit',
  'invDetail.field.paymentMethod': 'Payment Method',
  'invDetail.field.paymentStatus': 'Payment Status',
  'pm.bankTransfer': 'Bank Transfer',
  'pm.cash': 'Cash',
  'pm.creditCard': 'Credit Card',
  'pm.cheque': 'Cheque',
  'pm.other': 'Other',
  'ps.pending': 'Pending',
  'ps.paid': 'Paid',
  'ps.overdue': 'Overdue',
  'ps.partial': 'Partial',
  'lineItems.heading': 'Line Items',
  'lineItems.add': 'Add Line Item',
  'lineItems.description': 'Description',
  'lineItems.qty': 'Qty',
  'lineItems.unitPrice': 'Unit Price',
  'lineItems.total': 'Total',
  'lineItems.subtotal': 'Line items subtotal',
  'lineItems.syncToTotal': 'Sync to Total Amount field',
  'confidence.heading': 'Confidence Check',
  'confidence.subtitle': 'Per-field AI extraction confidence',
  'confidence.high': 'High',
  'confidence.medium': 'Medium',
  'confidence.low': 'Low',
  'confidence.highLabel': 'High Confidence',
  'confidence.mediumLabel': 'Medium Confidence',
  'confidence.lowLabel': 'Low Confidence',
  'mociBlock.heading': 'MOCI Compliance',
  'mociBlock.subtitle': 'Kuwait MOCI requirements',
  'mociBlock.compliant': 'Compliant',
  'mociBlock.partiallyCompliant': 'Partially Compliant',
  'mociBlock.nonCompliant': 'Non-Compliant',
  'mociBlock.disclaimer':
    'CR number not validated against the official registry',
  'toast.changesSaved': 'Changes saved',
  'firmAdmin.title': 'Firm Admin Dashboard',
  'firmAdmin.subtitle': 'Firm-wide filing readiness and team management',
  'firmAdmin.reports': 'Reports',
  'firmAdmin.firmSettings': 'Firm Settings',
  'firmAdmin.refresh': 'Refresh',
  'firmAdmin.stat.invoicesMonth': 'Total Client Files',
  'firmAdmin.stat.activeUsers': 'Active Users This Month',
  'firmAdmin.stat.avgInvoicesPerUser': 'Ready for Filing',
  'firmAdmin.stat.avgMoci': 'Not Ready Yet',
  'firmAdmin.perf.heading': 'Team Performance',
  'firmAdmin.perf.subtitle': 'Invoices processed per team member this month',
  'range.daily': 'Daily',
  'range.weekly': 'Weekly',
  'range.monthly': 'Monthly',
  'firmAdmin.moci.heading': 'MOCI Compliance by Member',
  'firmAdmin.moci.subtitle': 'Average MOCI score per team member (0-10)',
  'firmAdmin.moci.strong': 'Strong',
  'firmAdmin.moci.moderate': 'Moderate',
  'firmAdmin.moci.weak': 'Weak',
  'firmAdmin.team.heading': 'Team Management',
  'firmAdmin.team.invite': 'Invite Member',
  'team.col.name': 'Name',
  'team.col.email': 'Email',
  'team.col.role': 'Role',
  'team.col.usage': 'Usage This Month',
  'team.col.avgCompliance': 'Avg Compliance',
  'team.col.lastLogin': 'Last Login',
  'team.col.actions': 'Actions',
  'role.admin': 'admin',
  'role.member': 'member',
  'action.edit': 'Edit',
  'action.remove': 'Remove',
  'alert.approachingLimit': 'approaching limit',
  'alert.atLimit': 'at limit',
  'firmSettings.title': 'Firm Settings',
  'firmSettings.firmName': 'Firm Name',
  'firmSettings.plan': 'Plan',
  'firmSettings.standard': 'Standard',
  'firmSettings.perUserLimit': 'Per-User Invoice Limit',
  'firmSettings.save': 'Save',
  'firmSettings.cancel': 'Cancel',
  'platformAdmin.title': 'Platform Admin',
  'platformAdmin.subtitle': 'Top-level platform administration',
  'platformAdmin.stat.totalFirms': 'Total Firms',
  'platformAdmin.stat.totalUsers': 'Total Users',
  'platformAdmin.stat.invoicesMonth': 'Invoices This Month',
  'platformAdmin.stat.mrr': 'MRR',
  'platformAdmin.invites.heading': 'Firm Invites',
  'platformAdmin.invites.addFirm': 'Add Firm',
  'platformAdmin.invites.col.firmName': 'Firm Name',
  'platformAdmin.invites.col.inviteeEmail': 'Invitee Email',
  'platformAdmin.invites.col.tier': 'Tier',
  'platformAdmin.invites.col.status': 'Status',
  'platformAdmin.invites.col.expires': 'Expires',
  'platformAdmin.invites.col.actions': 'Actions',
  'invite.status.pending': 'pending',
  'invite.status.accepted': 'accepted',
  'invite.status.expired': 'expired',
  'invite.copyLink': 'Copy Link',
  'invite.revoke': 'Revoke',
  'platformAdmin.firms.heading': 'Firms Overview',
  'platformAdmin.firms.col.users': 'Users',
  'platformAdmin.firms.col.invoicesMonth': 'Invoices (Month)',
  'platformAdmin.firms.col.tier': 'Tier',
  'platformAdmin.firms.col.mrr': 'MRR (KWD)',
  'platformAdmin.firms.col.created': 'Created',
  'platformAdmin.firms.edit': 'Edit',
  'platformAdmin.firms.manage': 'Manage',
  'platformAdmin.users.heading': 'User Management',
  'platformAdmin.users.searchPlaceholder': 'Search users by email',
  'platformAdmin.users.col.email': 'Email',
  'platformAdmin.users.col.name': 'Name',
  'platformAdmin.users.col.firm': 'Firm',
  'platformAdmin.users.col.role': 'Role',
  'platformAdmin.users.col.superAdmin': 'Super Admin',
  'platformAdmin.users.makeMember': 'Make member',
  'platformAdmin.users.revokeSa': 'Revoke SA',
  'demo.tab.accountant': 'Accountant View',
  'demo.tab.firmAdmin': 'Firm Admin View',
  'demo.heading': 'See QaydReady in Action',
  'demo.subtitle': 'Explore the exact interface your team will use',
  'demo.watermark.badge': 'DEMO MODE \u2014 Sample Data',
  'demo.watermark.text': 'DEMO',
  'demo.netLegend.label': 'Net legend:',
  'demo.netLegend.positive': 'positive',
  'demo.netLegend.negative': 'negative',
  'demo.netLegend.zero': 'zero',
  'demo.clientFiles.title': 'Client Files',
  'demo.clientFiles.subtitle':
    "Drag cards to reorder. Click a card to open its dedicated workspace, or mark it complete when you're done.",
  'demo.clientFiles.newClient': 'New Client File',
  'demo.dropzone.title': 'Drag & drop invoices here',
  'demo.dropzone.subtitle': 'PDF, JPG, or PNG \u2014 up to 10MB each.',
  'demo.unassigned.title': 'Unassigned Invoices',
  'demo.unassigned.subtitle':
    "Invoices that haven't been moved into a client file yet.",
  'demo.card.invoiceCount': '{count} invoices',
  'demo.card.complete': 'Complete',
  'demo.card.markComplete': 'Mark Complete',
  'demo.card.markIncomplete': 'Mark Incomplete',
  'demo.card.credit': 'Credit',
  'demo.card.debit': 'Debit',
  'demo.card.net': 'Net',

  // ── Dashboard visual rebuild (Aug 2026) ─────────────────────────────────
  'dashboard.newClientFile': 'New Client File',
  'dashboard.uploadTrialBalance': 'Import Financial Data',
  'dashboard.summary.totalClients': 'Total Client Files',
  'dashboard.summary.qaydReady': 'Qayd Ready',
  'dashboard.summary.qaydPending': 'Qayd Pending',
  'dashboard.needsAttention.title': 'Needs Attention',
  'dashboard.needsAttention.subtitle': 'Fields still missing across your client files.',
  'dashboard.needsAttention.col.client': 'Client File',
  'dashboard.needsAttention.col.section': 'Section',
  'dashboard.needsAttention.col.missing': 'Missing Field',
  'dashboard.needsAttention.col.action': 'Action',
  'dashboard.needsAttention.open': 'Open',
  'dashboard.needsAttention.allReady': 'All client files are Qayd ready.',
  'dashboard.needsAttention.loading': 'Loading missing fields…',
  // Section labels used inside the Needs Attention table
  'dashboard.section.entity': 'Entity Information',
  'dashboard.section.income': 'Income Statement',
  'dashboard.section.balance': 'Balance Sheet',
  'dashboard.section.cash': 'Cash Flows',
  'dashboard.section.notes': 'Notes',
  // Missing-field labels (spec text copied verbatim)
  'dashboard.field.reporting_entity_name': 'Reporting entity name',
  'dashboard.field.commercial_registration_number': 'CR number',
  'dashboard.field.audit_firm_name': 'Audit firm name',
  'dashboard.field.auditor_name': 'Auditor name',
  'dashboard.field.fiscal_year_start_date': 'Fiscal year start date',
  'dashboard.field.fiscal_year_end_date': 'Fiscal year end date',
  'dashboard.field.revenue': 'Revenue',
  'dashboard.field.cost_of_sales': 'Cost of sales',
  'dashboard.field.distribution_costs': 'Distribution costs',
  'dashboard.field.administrative_expenses': 'Administrative expenses',
  'dashboard.field.trade_receivables': 'Trade and other receivables',
  'dashboard.field.cash': 'Cash and cash equivalents',
  'dashboard.field.trade_payables': 'Trade and other payables',
  'dashboard.field.issued_capital': 'Issued capital',
  'dashboard.field.cash_from_customers': 'Cash receipts from customers',
  'dashboard.field.cash_beginning': 'Cash at beginning of period',
  'dashboard.field.basis_of_preparation': 'Basis of preparation',
  'dashboard.field.ifrs_compliance': 'IFRS compliance statement',
  // Readiness card polish
  'readiness.openClientFile': 'Open Client File',
  'readiness.qaydReady': 'Qayd Ready',
  'readiness.qaydPending': 'Qayd Pending',
  'readiness.requiredFields': 'required fields',
  'readiness.groupEntity': 'Entity',
  'readiness.groupIncome': 'Income',
  'readiness.groupBalance': 'Balance',
  'readiness.groupCash': 'Cash',
  'readiness.groupNotes': 'Notes',

  // ── QaydReady demo (readiness view) ─────────────────────────────────────
  // Dashboard
  'demo.dashboard.title': 'Dashboard',
  'demo.dashboard.subtitle': 'Organize your client files and prepare Qayd filings',
  'demo.dashboard.clientFiles': 'Client Files',
  'demo.summary.totalClients': 'Total Client Files',
  'demo.summary.qaydReady': 'Qayd Ready',
  'demo.summary.pending': 'Qayd Pending',
  'demo.badge.ready': 'QAYD READY',
  'demo.badge.pending': 'QAYD PENDING',
  'demo.badge': 'DEMO MODE — Sample Data',
  'demo.backToSite': 'Back to Site',
  'demo.tabs.accountant': 'Accountant View',
  'demo.tabs.firmAdmin': 'Firm Admin View',
  'demo.actions.refresh': 'Refresh',
  'demo.actions.uploadTb': 'Import Financial Data',
  'demo.card.fye': 'Fiscal year end',
  'demo.card.fields': 'required fields',
  'demo.card.entity': 'Entity',
  'demo.card.income': 'Income',
  'demo.card.balance': 'Balance',
  'demo.card.cash': 'Cash',
  'demo.card.notes': 'Notes',

  // Client file view — header + stat tiles
  'demo.detail.back': 'Back to Dashboard',
  'demo.stat.readiness': 'Readiness',
  'demo.stat.entityInfo': 'Entity Info',
  'demo.stat.statements': 'Statements',
  'demo.stat.notes': 'Notes',

  // Client file view — tabs
  'demo.detail.tab.entity': 'Entity Information',
  'demo.detail.tab.income': 'Income Statement',
  'demo.detail.tab.balance': 'Balance Sheet',
  'demo.detail.tab.cash': 'Cash Flows',
  'demo.detail.tab.equity': 'Equity',
  'demo.detail.tab.notes': 'Notes',
  'demo.detail.tab.xbrl': 'Generate XBRL',

  // Entity Information tab — the 6 required XBRL entity fields
  'demo.entity.title': 'Entity Information',
  'demo.entity.fields': 'required fields',
  'demo.entity.entityName': 'Reporting Entity Name',
  'demo.entity.crNumber': 'CR Number',
  'demo.entity.auditFirm': 'Audit Firm Name',
  'demo.entity.auditorName': 'Auditor Name',
  'demo.entity.fyStart': 'Fiscal Year Start',
  'demo.entity.fyEnd': 'Fiscal Year End',

  // Trial balance importer (Income Statement tab)
  'demo.tb.title': 'Import Financial Data',
  'demo.tb.subtitle': 'Drop an .xlsx or .csv trial balance to auto-populate the income statement fields.',
  'demo.tb.button': 'Choose File',

  // Income Statement rows
  'demo.income.revenue': 'Revenue',
  'demo.income.cogs': 'Cost of Goods Sold',
  'demo.income.opex': 'Operating Expenses',
  'demo.income.netIncome': 'Net Income',

  // Balance Sheet rows
  'demo.balance.assets': 'Total Assets',
  'demo.balance.liabilities': 'Total Liabilities',
  'demo.balance.equity': 'Total Equity',
  'demo.balance.cash': 'Cash & Equivalents',

  // Cash Flows rows
  'demo.cash.operating': 'Cash from Operations',
  'demo.cash.netChange': 'Net Change in Cash',

  // Equity tab placeholder
  'demo.equity.placeholder': 'Statement of Changes in Equity is derived automatically from the income statement and balance sheet.',

  // Notes tab
  'demo.notes.policies': 'Accounting Policies',
  'demo.notes.related': 'Related Party Transactions',
  'demo.notes.empty': 'Not yet provided.',

  // Generic value placeholder
  'demo.value.missing': 'Missing',

  // XBRL generation tab
  'demo.xbrl.readyTitle': 'Ready to Generate XBRL',
  'demo.xbrl.pendingTitle': 'Missing Required Fields',
  'demo.xbrl.readyBody': 'All 18 required fields are present. Generate the XBRL package for Qayd submission.',
  'demo.xbrl.pendingBody': 'fields are ready. Complete the remaining fields before generating XBRL.',
  'demo.xbrl.button': 'Generate XBRL Package',

  // Firm admin view
  'demo.firm.title': 'Firm Overview',
  'demo.firm.subtitle': 'Team readiness across all client files.',
  'demo.firm.teamSize': 'Team Members',
  'demo.firm.filesReady': 'Client Files Ready',
  'demo.firm.readyRate': 'Firm Readiness',
  'demo.firm.team': 'Team Members',
  'demo.firm.col.name': 'Name',
  'demo.firm.col.role': 'Role',
  'demo.firm.col.progress': 'Files Ready',
  'demo.firm.col.rate': 'Rate',

  // XBRL Export module
  'xbrl.tabs.invoices': 'Invoices',
  'xbrl.tabs.xbrl': 'XBRL Export',
  'xbrl.entity.heading': 'Entity Information',
  'xbrl.entity.name': 'Reporting Entity Name',
  'xbrl.entity.auditFirm': 'Audit Firm Name',
  'xbrl.entity.cr': 'CR Number',
  'xbrl.entity.auditor': 'Auditor Name',
  'xbrl.entity.fiscalStart': 'Fiscal Year Start Date',
  'xbrl.entity.fiscalEnd': 'Fiscal Year End Date',
  'xbrl.entity.standard': 'Accounting Standard',
  'xbrl.entity.currency': 'Reporting Currency',
  'xbrl.entity.edit': 'Edit',
  'xbrl.entity.save': 'Save',
  'xbrl.entity.saving': 'Saving...',
  'xbrl.entity.cancel': 'Cancel',
  'xbrl.entity.saved': 'Entity information saved.',
  'xbrl.entity.saveFailed': 'Failed to save entity information.',
  'xbrl.entity.loadFailed': 'Failed to load saved entity information.',
  'xbrl.summary.totalRevenue': 'Total Revenue',
  'xbrl.summary.totalExpenses': 'Total Expenses',
  'xbrl.summary.grossProfit': 'Gross Profit',
  'xbrl.summary.invoiceCount': 'Total Invoices',
  'xbrl.summary.netprofit': 'Net Profit',
  'xbrl.summary.totalassets': 'Total Assets',
  'xbrl.readiness.label': 'Readiness Score',
  'xbrl.readiness.entityIncomplete':
    'Entity information incomplete \u2014 please complete all required fields',
  'xbrl.readiness.pending':
    'Complete all required fields across the 5 statements to generate your XBRL file',
  'xbrl.map.heading': 'IFRS Taxonomy Mapping',
  'xbrl.map.subtitle':
    'Your invoice data mapped to IFRS XBRL tags for Qayd submission',
  'xbrl.map.col.item': 'Financial Item',
  'xbrl.map.col.source': 'Source',
  'xbrl.map.col.tag': 'XBRL Tag',
  'xbrl.map.col.value': 'Value (KWD)',
  'xbrl.map.revenue': 'Revenue',
  'xbrl.map.costOfSales': 'Cost of Sales',
  'xbrl.map.grossProfit': 'Gross Profit',
  'xbrl.map.professional': 'Professional Services',
  'xbrl.map.construction': 'Construction',
  'xbrl.map.wholesale': 'Wholesale Trade',
  'xbrl.map.food': 'Food & Beverage',
  'xbrl.map.logistics': 'Logistics',
  'xbrl.map.other': 'Other',
  'xbrl.map.source.credit': 'Credit invoices total',
  'xbrl.map.source.debit': 'Debit invoices total',
  'xbrl.map.source.net': 'Net (Credit minus Debit)',
  'xbrl.map.source.professional': 'Category: Professional Services',
  'xbrl.map.source.construction': 'Category: Construction',
  'xbrl.map.source.wholesale': 'Category: Wholesale Trade',
  'xbrl.map.source.food': 'Category: Food & Beverage',
  'xbrl.map.source.logistics': 'Category: Logistics',
  'xbrl.map.source.other': 'All remaining categories',
  'xbrl.ready.heading': 'XBRL Readiness Check',
  'xbrl.check.entityName': 'Reporting entity name present',
  'xbrl.check.crNumber': 'CR number entered',
  'xbrl.check.fiscalStart': 'Fiscal year start date set',
  'xbrl.check.fiscalEnd': 'Fiscal year end date set',
  'xbrl.check.standard': 'Accounting standard confirmed (IFRS)',
  'xbrl.check.revenue': 'Revenue data available',
  'xbrl.check.expenses': 'Expense data available',
  'xbrl.check.currency': 'Currency confirmed (KWD)',
  'xbrl.check.auditorName': 'Auditor name entered',
  'xbrl.check.auditFirm': 'Audit firm name entered',
  'xbrl.ready.scoreLabel': 'out of 10',
  'xbrl.ready.notReady': 'Complete required fields before exporting',
  'xbrl.ready.almostReady': 'Almost Ready \u2014 complete missing fields',
  'xbrl.ready.almost': 'Almost Ready \u2014 complete missing fields',
  'xbrl.ready.ready': 'Ready to Export',
  'xbrl.btn.generate': 'Generate XBRL File',
  'xbrl.btn.generateTooltip': 'Complete required fields to enable export',
  'xbrl.btn.sample': 'Download Sample File',
  'xbrl.btn.portal': 'View Qayd Portal',
  'xbrl.how.heading': 'How to Submit to Qayd Portal',
  'xbrl.how.step1':
    'Click "Generate XBRL File" above to download your instance document.',
  'xbrl.how.step2':
    'Log in to the Qayd portal at qayd.moci.gov.kw using your Kuwait Mobile ID.',
  'xbrl.how.step3':
    'Navigate to the Financial Statements submission section and upload the generated XBRL file.',
  'xbrl.how.step4':
    'Review the portal validation results and submit for regulatory review.',
  'xbrl.how.note':
    'Review timelines are determined by MOCI. Keep a copy of the generated file for your records.',
  'xbrl.taxonomyFootnote':
    'Tags follow the IFRS 2024 taxonomy as recognised by the Kuwait Ministry of Commerce & Industry (MOCI).',
  'xbrl.qaydReady': 'Qayd Ready',
  'xbrl.qaydPending': 'Qayd Pending',
  'xbrl.required': 'Required',
  'fs.readiness.heading': 'Filing Readiness',
  'fs.readiness.subheading':
    'Required XBRL fields across Entity Info + 4 IFRS statements',
  'fs.readiness.fields': 'required',
  'xbrl.tabs.ariaLabel': 'Client file sections',
  'xbrl.toast.completeRequired':
    'Complete all required fields before generating.',
  'xbrl.toast.generated':
    'XBRL file generated and logged to submission history.',
  'xbrl.toast.generateFailed':
    'Could not generate the XBRL submission. Please try again.',
  'xbrl.toast.validationErrors':
    'Validation found errors. Please fix them before downloading.',
  'xbrl.toast.validationWarnings':
    'Validation passed with warnings. Review them before downloading.',
  'xbrl.toast.validationPassed':
    'Validation passed. Your XBRL file is ready to download.',
  'xbrl.toast.sampleDownloaded': 'Sample XBRL file downloaded.',
  'xbrl.history.heading': 'Submission History',
  'xbrl.history.subtitle':
    'Every generated XBRL file is logged here for your records.',
  'xbrl.history.empty':
    'No XBRL files have been generated yet for this client.',
  'xbrl.history.col.filename': 'Filename',
  'xbrl.history.col.period': 'Fiscal Period',
  'xbrl.history.col.score': 'Readiness',
  'xbrl.history.col.generated': 'Generated At',
  'xbrl.history.col.actions': 'Actions',
  'xbrl.history.col.download': 'Download',
  'xbrl.history.col.delete': 'Delete',
  'xbrl.history.deleteConfirm': 'Delete this submission record?',
  'xbrl.history.deleted': 'Submission deleted.',
  'xbrl.history.deleteFailed': 'Could not delete the submission.',
  'xbrl.history.downloadFailed': 'Could not download this submission.',
  'xbrl.history.loadFailed': 'Could not load submission history.',
  'xbrl.history.periodMissing': '\u2014',

  'fs.loading': 'Loading financial statements\u2026',
  'fs.tab.income': 'Income Statement',
  'fs.tab.balance': 'Balance Sheet',
  'fs.tab.cashflows': 'Cash Flows',
  'fs.tab.equity': 'Equity',
  'fs.tab.notes': 'Notes',
  'fs.tab.generate': 'Generate XBRL',
  'fs.income.title':
    'Statement of Profit or Loss and Other Comprehensive Income',
  'fs.income.subtitle': 'For the year ended {date}',
  'fs.balance.title': 'Statement of Financial Position',
  'fs.balance.subtitle': 'As at {date}',
  'fs.cash.title': 'Statement of Cash Flows',
  'fs.equity.title': 'Statement of Changes in Equity',
  'fs.notes.title': 'Notes to the Financial Statements',
  'fs.generate.title': 'Generate XBRL Filing',
  'fs.generate.subtitle':
    'Review readiness, complete entity information, then generate your IFRS-tagged XBRL filing.',
  'fs.section.revenue': 'Revenue',
  'fs.section.expenses': 'Expenses',
  'fs.section.oci': 'Other Comprehensive Income',
  'fs.section.ncAssets': 'Non-current Assets',
  'fs.section.cAssets': 'Current Assets',
  'fs.section.ncLiab': 'Non-current Liabilities',
  'fs.section.cLiab': 'Current Liabilities',
  'fs.section.equity': 'Equity',
  'fs.section.operating': 'Operating Activities',
  'fs.section.investing': 'Investing Activities',
  'fs.section.financing': 'Financing Activities',
  'fs.section.recon': 'Reconciliation',
  'fs.row.grossProfit': 'Gross profit',
  'fs.row.profitBeforeTax': 'Profit before tax',
  'fs.row.profitForPeriod': 'Profit for the period',
  'fs.row.totalOci': 'Total other comprehensive income',
  'fs.row.totalCompIncome': 'Total comprehensive income',
  'fs.row.totalNcAssets': 'Total non-current assets',
  'fs.row.totalCAssets': 'Total current assets',
  'fs.row.totalAssets': 'TOTAL ASSETS',
  'fs.row.totalNcLiab': 'Total non-current liabilities',
  'fs.row.totalCLiab': 'Total current liabilities',
  'fs.row.totalLiab': 'TOTAL LIABILITIES',
  'fs.row.totalEquity': 'TOTAL EQUITY',
  'fs.row.totalEquityLiab': 'TOTAL EQUITY AND LIABILITIES',
  'fs.row.netOperating': 'Net cash from operating activities',
  'fs.row.netInvesting': 'Net cash from investing activities',
  'fs.row.netFinancing': 'Net cash from financing activities',
  'fs.row.netCashChange': 'Net increase/decrease in cash',
  'fs.row.cashAtEnd': 'Cash at end of period',
  'fs.save.income': 'Save Income Statement',
  'fs.save.balance': 'Save Balance Sheet',
  'fs.save.cash': 'Save Cash Flows',
  'fs.save.equity': 'Save Equity',
  'fs.save.notes': 'Save Notes',
  'fs.balance.matches': 'Total Assets = Total Equity and Liabilities.',
  'fs.balance.mismatch': 'Balance sheet does not balance.',
  'fs.equity.col.movement': 'Movement',
  'fs.equity.col.shareCapital': 'Share Capital',
  'fs.equity.col.retainedEarnings': 'Retained Earnings',
  'fs.equity.col.otherReserves': 'Other Reserves',
  'fs.equity.col.totalEquity': 'Total Equity',
  'fs.equity.row.opening': 'Opening balance',
  'fs.equity.row.tci': 'Total comprehensive income',
  'fs.equity.row.tciHint': 'Auto-pulled from Income Statement',
  'fs.equity.row.dividends': 'Dividends paid',
  'fs.equity.row.issuances': 'Share issuances',
  'fs.equity.row.closing': 'Closing balance',
  'fs.notes.basis': 'Basis of preparation',
  'fs.notes.goingConcern': 'Going concern statement',
  'fs.notes.ifrs': 'IFRS compliance statement',
  'fs.notes.policies': 'Significant accounting policies',
  'fs.notes.related': 'Related party transactions',
  'fs.notes.contingent': 'Contingent liabilities',
  'fs.notes.events': 'Events after reporting period',
  'fs.readiness.heading': 'Readiness Summary',
  'fs.readiness.subtitle': 'Completion across the 5 IFRS statements',
  'fs.readiness.qaydReady': 'QAYD READY',
  'fs.readiness.qaydPending': 'QAYD PENDING',
  'fs.readiness.fieldsComplete': '{filled}/{total} fields complete',
  'fs.toast.loadFailed': 'Failed to load saved financial statements',
  'fs.toast.saved': '{label} saved',
  'fs.toast.saveFailed': 'Failed to save {label}',
  'fs.label.incomeStatement': 'Income statement',
  'fs.label.balanceSheet': 'Balance sheet',
  'fs.label.cashFlows': 'Cash flows',
  'fs.label.equity': 'Statement of changes in equity',
  'fs.label.notes': 'Notes',
  'fs.li.revenue': 'Revenue',
  'fs.li.otherIncome': 'Other income',
  'fs.li.costOfSales': 'Cost of sales',
  'fs.li.distributionCosts': 'Distribution costs',
  'fs.li.administrativeExpenses': 'Administrative expenses',
  'fs.li.otherExpenses': 'Other expenses',
  'fs.li.financeIncome': 'Finance income',
  'fs.li.financeCosts': 'Finance costs',
  'fs.li.shareOfProfit': 'Share of profit of associates',
  'fs.li.incomeTax': 'Income tax expense',
  'fs.li.revaluationSurplus': 'Revaluation surplus',
  'fs.li.remeasurement': 'Remeasurement of defined benefit plans',
  'fs.li.ppe': 'Property, plant and equipment',
  'fs.li.investmentProperty': 'Investment property',
  'fs.li.intangibles': 'Intangible assets',
  'fs.li.goodwill': 'Goodwill',
  'fs.li.investmentsAssociates': 'Investments in associates',
  'fs.li.otherFinancialNc': 'Other financial assets \u2014 non-current',
  'fs.li.deferredTaxAssets': 'Deferred tax assets',
  'fs.li.inventories': 'Inventories',
  'fs.li.tradeReceivables': 'Trade and other receivables',
  'fs.li.cash': 'Cash and cash equivalents',
  'fs.li.otherCurrentAssets': 'Other current assets',
  'fs.li.financialLiabNc': 'Financial liabilities \u2014 non-current',
  'fs.li.deferredTaxLiab': 'Deferred tax liabilities',
  'fs.li.provisionsNc': 'Provisions \u2014 non-current',
  'fs.li.tradePayables': 'Trade and other payables',
  'fs.li.financialLiabC': 'Financial liabilities \u2014 current',
  'fs.li.currentTaxLiab': 'Current tax liabilities',
  'fs.li.provisionsC': 'Provisions \u2014 current',
  'fs.li.issuedCapital': 'Issued capital',
  'fs.li.retainedEarnings': 'Retained earnings',
  'fs.li.otherReserves': 'Other reserves',
  'fs.li.cashFromCustomers': 'Cash receipts from customers',
  'fs.li.cashToSuppliers': 'Cash paid to suppliers and employees',
  'fs.li.taxesPaid': 'Income taxes paid',
  'fs.li.otherOperating': 'Other operating cash flows',
  'fs.li.purchasePpe': 'Purchase of property plant and equipment',
  'fs.li.proceedsDisposal': 'Proceeds from disposal of assets',
  'fs.li.purchaseInvestments': 'Purchase of investments',
  'fs.li.proceedsInvestments': 'Proceeds from investments',
  'fs.li.proceedsBorrowings': 'Proceeds from borrowings',
  'fs.li.repaymentBorrowings': 'Repayment of borrowings',
  'fs.li.dividendsPaid': 'Dividends paid',
  'fs.li.cashBeginning': 'Cash at beginning of period',
  'fsExtract.conflictTitle':
    'Extracted value differs from invoice data \u2014 which should be used?',
  'fsExtract.invoice': 'Invoice',
  'fsExtract.extracted': 'Extracted',
  'fsExtract.keepInvoice': 'Keep Invoice Data',
  'fsExtract.useExtracted': 'Use Extracted Value',
  'fs.aria.tabs': 'Financial statement sections',

  'xbrlVal.title': 'XBRL Validation Report',
  'xbrlVal.subtitle': 'Pre-export validation across 4 layers',
  'xbrlVal.score': 'Validation Score',
  'xbrlVal.layer.structural': 'Structural Validation',
  'xbrlVal.layer.business': 'Business Rules',
  'xbrlVal.layer.qayd': 'Qayd-specific Rules',
  'xbrlVal.layer.taxonomy': 'IFRS Taxonomy',
  'xbrlVal.passed': 'Passed',
  'xbrlVal.failed': 'Failed',
  'xbrlVal.warning': 'Warning',
  'xbrlVal.errorsFound': '{count} errors',
  'xbrlVal.warningsFound': '{count} warnings',
  'xbrlVal.cta.fix': 'Fix {count} errors',
  'xbrlVal.cta.review': 'Review warnings & download',
  'xbrlVal.cta.download': 'Download XBRL file',
  'xbrlVal.goToField': 'Go to field',
  'xbrlVal.summary.allPassed': 'All validation checks passed.',
  'xbrlVal.summary.someFailed':
    '{errors} error(s) and {warnings} warning(s) detected.',
  'xbrlVal.close': 'Close',

  'xbrl.fsSummary.heading': 'Financial Statements Summary',
  'xbrl.fsSummary.subtitle':
    'Read-only roll-up of the totals captured in the five IFRS statement tabs above.',
  'xbrl.fsSummary.income.title': 'Income Statement',
  'xbrl.fsSummary.income.totalRevenue': 'Total revenue',
  'xbrl.fsSummary.income.totalExpenses': 'Total expenses',
  'xbrl.fsSummary.income.profitForPeriod': 'Profit for the period',
  'xbrl.fsSummary.income.totalComprehensive': 'Total comprehensive income',
  'xbrl.fsSummary.balance.title': 'Balance Sheet',
  'xbrl.fsSummary.balance.totalAssets': 'Total assets',
  'xbrl.fsSummary.balance.totalLiabilities': 'Total liabilities',
  'xbrl.fsSummary.balance.totalEquity': 'Total equity',
  'xbrl.fsSummary.balance.balanced':
    'Balance check: Total Assets = Total Equity and Liabilities.',
  'xbrl.fsSummary.balance.notBalanced':
    'Balance check: Balance sheet does not balance.',
  'xbrl.fsSummary.cash.title': 'Cash Flows',
  'xbrl.fsSummary.cash.operating': 'Net cash from operating activities',
  'xbrl.fsSummary.cash.investing': 'Net cash from investing activities',
  'xbrl.fsSummary.cash.financing': 'Net cash from financing activities',
  'xbrl.fsSummary.cash.netChange': 'Net increase/decrease in cash',
  'xbrl.fsSummary.equity.title': 'Statement of Changes in Equity',
  'xbrl.fsSummary.equity.closing': 'Closing total equity',
  'xbrl.fsSummary.notes.title': 'Notes',
  'xbrl.fsSummary.notes.basis': 'Basis of preparation',
  'xbrl.fsSummary.notes.empty': 'Not yet recorded.',
};

/** Arabic dictionary — Kuwaiti Arabic copy for RTL rendering. */
const AR: Dict = {
  // Header / nav
  'nav.howItWorks': 'كيف يعمل',
  'nav.features': 'المميزات',
  'nav.pricing': 'الأسعار',
  'nav.forFirms': 'للشركات',
  'nav.demo': 'عرض توضيحي',
  'nav.dashboard': 'لوحة التحكم',
  'nav.firmAdmin': 'الإدارة',
  'nav.platformAdmin': 'الإدارة',
  'nav.signOut': 'تسجيل الخروج',
  'nav.signIn': 'تسجيل الدخول',
  'nav.login': 'تسجيل الدخول',
  'nav.signUp': 'إنشاء حساب',

  // Section 2 — Hero
  'hero.eyebrow': 'قيد / إعداد ملف XBRL',
  'hero.headline1': 'كل شركة كويتية',
  'hero.headline2': 'تُقدّم XBRL بحلول 2027.',
  'hero.headline3': 'كن جاهزاً.',
  'hero.subtext':
    'تُحوّل QaydReady القوائم المالية التي تُعدّها فعلاً إلى ملفات XBRL جاهزة لقيد. يتم فحص كل حقل مطلوب قبل التصدير — لمراجعة المحاسب، قبل التقديم.',
  'hero.ctaPrimary': 'شاهد العرض التوضيحي',
  'hero.ctaSecondary': 'تحدث معنا عن شركتك',

  'heroCard.header': 'إنشاء ملف XBRL',
  'heroCard.qaydReady': 'جاهز لقيد',
  'heroCard.readinessLabel': 'ملخص الجاهزية',
  'heroCard.fieldsLabel': 'حقل مطلوب',
  'heroCard.entity': 'معلومات المنشأة',
  'heroCard.income': 'قائمة الدخل',
  'heroCard.balance': 'قائمة المركز المالي',
  'heroCard.cashflows': 'التدفقات النقدية',
  'heroCard.notes': 'الإيضاحات',
  'heroCard.button': 'إنشاء ملف XBRL',

  // Section 3 — Deadline
  'deadline.big1': '1 يناير 2027',
  'deadline.small1':
    'يصبح تقديم XBRL إلزامياً لكل منشأة كويتية.',
  'deadline.big2': 'جميع المنشآت',
  'deadline.small2':
    'بدون استثناءات — كل كيان قانوني مسجل في الكويت يجب أن يُقدّم.',
  'deadline.big3': '18 حقلاً',
  'deadline.small3':
    'مطلوبة في كل ملف تقديم. QaydReady تتابعها جميعاً.',
  'how.checkTitle': 'لا شيء يُصدَّر دون فحص',
  'how.checkBody':
    'يتم التحقق من كل ملف مقابل الحقول الـ 18 المطلوبة من قيد قبل التصدير. إذا كان هناك أي نقص، تُخبرك QaydReady بالضبط بما هو ناقص — ويبقى ملف XBRL مُقفلاً حتى يكتمل.',

  // Section 4 — How It Works
  'how.heading': 'كيف يعمل',
  'how.subtitle':
    'أربع خطوات من البيانات المالية إلى ملف XBRL جاهز لقيد.',
  'how.step1Title': 'أنشئ ملف عميل',
  'how.step1Body':
    'أنشئ مساحة عمل لكل منشأة تُقدّم لها. اسم المنشأة، رقم السجل التجاري، بيانات المدقق، السنة المالية.',
  'how.step2Title': 'أدخل البيانات المالية',
  'how.step2Body':
    'ارفع ميزان المراجعة أو أدخل الأرقام مباشرة عبر قائمة الدخل، المركز المالي، التدفقات النقدية، حقوق الملكية، والإيضاحات.',
  'how.step3Title': 'راجع الجاهزية',
  'how.step3Body':
    'يتم تقييم كل ملف عميل مقابل الحقول الـ 18 المطلوبة. تُشار البيانات الناقصة قبل التقديم، لا بعده.',
  'how.step4Title': 'أنشئ ملف XBRL',
  'how.step4Body':
    'عند 18/18، صدّر مستند XBRL مكتملاً موسوماً وفق IFRS، جاهزاً للرفع إلى بوابة قيد.',

  // Section 5 — Features
  'features.heading': 'مبنية لموسم التقديم',
  'features.subtitle':
    'مصممة وفق طريقة عمل شركات المحاسبة الكويتية فعلياً.',
  'features.workspacesTitle': 'مساحات عمل ملفات العملاء',
  'features.workspacesBody':
    'مساحة عمل واحدة لكل منشأة عميل. أدر كل ملف تقديم في شركتك من لوحة تحكم واحدة.',
  'features.readinessTitle': 'فحص جاهزية من 18 نقطة',
  'features.readinessBody':
    'كل حقل مطلوب لقيد، متتبع في الوقت الفعلي. شارة "جاهز لقيد" تظهر فقط عند 18/18.',
  'features.xbrlTitle': 'تصدير XBRL موسوم وفق IFRS',
  'features.xbrlBody':
    'ينشئ مستند XBRL مكتملاً مع وسوم تصنيف IFRS الصحيحة، ووحدات الدينار الكويتي، وسياقات الفترة.',
  'features.adminTitle': 'لوحة تحكم مدير الشركة',
  'features.adminBody':
    'اطّلع على جاهزية XBRL عبر كل ملف عميل وكل عضو فريق. اعرف بالضبط أين يقف موسم التقديم لديك.',
  'features.bilingualTitle': 'عربي وإنجليزي',
  'features.bilingualBody':
    'واجهة ثنائية اللغة كاملة مع دعم كامل من اليمين إلى اليسار. مصممة في الكويت، للكويت.',

  // Section 6 — Audience
  'audience.heading': 'طريقتان لاستخدام QaydReady',
  'audience.firm.eyebrow': 'الأساسي',
  'audience.firm.title': 'لشركات المحاسبة',
  'audience.firm.body':
    'خذ القوائم المالية التي تُعدّها فعلاً — قائمة الدخل، المركز المالي، التدفقات النقدية، حقوق الملكية، والإيضاحات — وحوّلها إلى ملف XBRL جاهز لقيد لكل عميل تُقدّم له. يتم فحص كل ملف مقابل جميع الحقول الـ 18 المطلوبة قبل أن يغادر شركتك، لتعرف أنه مكتمل قبل تقديمه.',
  'audience.firm.b1': 'قوائم مالية داخلة، ملف XBRL خارج',
  'audience.firm.b2': 'كل منشأة عميل في مساحة عمل واحدة',
  'audience.firm.b3': 'فحص اكتمال من 18 نقطة على كل ملف',
  'audience.firm.b4': 'لوحة جاهزية على مستوى الشركة',
  'audience.firm.b5': 'أعضاء فريق غير محدودين',
  'audience.firm.cta': 'احجز محادثة',
  'audience.single.eyebrow': 'التقديم المباشر',
  'audience.single.title': 'للشركات التي تُقدّم مباشرة',
  'audience.single.body':
    'أدخل قوائمك المالية المدققة وتقوم QaydReady بتحويلها إلى ملف XBRL جاهز لقيد — مع تطبيق نفس فحص الاكتمال قبل تنزيله.',
  'audience.single.b1': 'قوائم مالية داخلة، ملف XBRL خارج',
  'audience.single.b2': 'مساحة عمل لمنشأة واحدة',
  'audience.single.b3': 'نفس فحص الاكتمال من 18 نقطة',
  'audience.single.cta': 'إعداد ملف تقديم واحد',

  // Section 7 — Pricing
  'pricing.heading': 'الأسعار',
  'pricing.subtitle':
    'التسعير لكل ملف عميل. بدون رسوم منصة. مستخدمون غير محدودين.',
  'pricing.firm.eyebrow': 'لشركات المحاسبة',
  'pricing.firm.title': 'خطة الشركة',
  'pricing.firm.line1':
    'التسعير السنوي، لكل ملف عميل. مستخدمون غير محدودين. بدون رسوم منصة.',
  'pricing.firm.line2':
    'يتوفر تسعير الشريك المؤسس لعدد محدود من الشركات لموسم التقديم الأول.',
  'pricing.firm.cta': 'اطلب تسعير الشركة',
  'pricing.single.eyebrow': 'ملف تقديم واحد',
  'pricing.single.title': 'ملف تقديم واحد',
  'pricing.single.b1': 'منشأة واحدة. سنة مالية واحدة.',
  'pricing.single.b2': 'فحص جاهزية كامل من 18 نقطة.',
  'pricing.single.b3': 'تنزيل ملف XBRL.',
  'pricing.single.launchNote': 'يُعلَن عن السعر عند الإطلاق.',
  'pricing.single.cta': 'قريباً',

  // Section 8 — Disclaimer
  'disclaimer.text':
    'QaydReady أداة برمجية مستقلة. ليست تابعة لوزارة التجارة والصناعة أو أي جهة حكومية، ولا معتمدة أو مصادق عليها من قِبَل أي منها. تُعدّ QaydReady الملفات للمراجعة والتقديم. تظل المسؤولية النهائية عن دقة القوائم المالية وتقديمها على عاتق المحاسب والمنشأة المُبلِّغة.',

  // Section 9 — Contact
  'contact.eyebrow': 'تواصل معنا',
  'contact.heading': 'تواصل معنا',
  'contact.subtitle':
    'هل أنت مهتم بـ QaydReady لشركتك؟ أرسل لنا رسالة وسنتواصل معك.',
  'contact.fullName': 'الاسم الكامل',
  'contact.firmName': 'اسم الشركة',
  'contact.email': 'البريد الإلكتروني',
  'contact.phone': 'رقم الهاتف',
  'contact.clientFiles': 'عدد ملفات العملاء التي تُقدّم لها (اختياري)',
  'contact.message': 'الرسالة',
  'contact.send': 'إرسال الرسالة',
  'contact.messageSent': '\u2713 تم إرسال الرسالة',
  'contact.routeTo': 'تُرسَل الطلبات إلى',

  'footer.copyright': '\u00a9 2026 QaydReady. جميع الحقوق محفوظة.',

  // ================ Authenticated app — Arabic (unchanged from before) ================
  'dashboard.title': 'لوحة التحكم',
  'dashboard.subtitle': 'نظّم ملفات عملائك وجهّز تقديمات قيد',
  'dashboard.uploadInvoice': 'رفع ميزان المراجعة',
  'clientDetail.backToDashboard': 'العودة للوحة التحكم',
  'clientDetail.dropTitle': 'اسحب وأفلت الفواتير لـ {clientName}',
  'clientDetail.dropTitleFallback': 'اسحب وأفلت الفواتير لهذا العميل',
  'clientDetail.dropSubtitle':
    'سيتم تعيين الفواتير المرفوعة مباشرة لهذا الملف.',
  'clientDetail.searchPlaceholder':
    'البحث بالمورد أو المشتري أو رقم الفاتورة أو الفئة أو الرقم التجاري...',
  'clientDetail.stat.invoices': 'الفواتير',
  'clientDetail.stat.credit': 'دائن',
  'clientDetail.stat.debit': 'مدين',
  'clientDetail.stat.net': 'الصافي',
  'dashboard.refresh': 'تحديث',
  'dashboard.export': 'تصدير',
  'dashboard.loadInvoicesError': 'فشل تحميل الفواتير',
  'dashboard.invoiceSaved': 'تم حفظ الفاتورة بنجاح',
  'dashboard.noInvoicesToExport': 'لا توجد فواتير للتصدير',
  'dashboard.invoiceDeleted': 'تم حذف الفاتورة',
  'dashboard.deleteInvoiceError': 'فشل حذف الفاتورة',
  'dashboard.exportedCSV': 'تم تصدير {count} فاتورة بصيغة CSV',
  'dashboard.exportedExcel': 'تم تصدير {count} فاتورة بصيغة Excel',
  'dashboard.sheetName': 'فواتير غير مخصصة',
  'dashboard.processing': 'جارٍ المعالجة...',
  'dashboard.crunching': 'جارٍ معالجة الأرقام...',
  'dashboard.statusDone': 'تم',
  'dashboard.statusFailed': 'فشل',
  'dashboard.statusWaiting': 'في الانتظار',
  'dashboard.noSearchResults': 'لا توجد فواتير تطابق بحثك.',
  'dashboard.noUnassigned':
    'لا توجد فواتير غير مخصصة. ستظهر الملفات المرفوعة هنا حتى تنقلها إلى ملف عميل.',
  'export.invoiceDate': 'تاريخ الفاتورة',
  'export.vendorName': 'اسم المورد',
  'export.crNumber': 'رقم السجل التجاري',
  'export.buyerName': 'اسم المشتري',
  'export.invoiceNumber': 'رقم الفاتورة',
  'export.category': 'الفئة',
  'export.confidencePct': 'نسبة الثقة',
  'export.mociCompliance': 'امتثال وزارة التجارة',
  'export.status': 'الحالة',
  'export.notes': 'ملاحظات',
  'common.cancel': 'إلغاء',
  'common.save': 'حفظ',
  'common.delete': 'حذف',
  'common.edit': 'تعديل',
  'common.close': 'إغلاق',
  'common.viewDetails': 'عرض التفاصيل',
  'common.more': 'المزيد',
  'common.loading': 'جارٍ التحميل...',
  'clientFiles.reopenQuestion': 'إعادة فتح ملف العميل هذا؟',
  'clientFiles.markCompleteQuestion': 'تعليم ملف العميل هذا كمكتمل؟',
  'clientFiles.reopen': 'إعادة فتح',
  'moveDialog.loadClientsError': 'فشل تحميل ملفات العملاء',
  'moveDialog.movedUnassigned': 'تم نقل الفاتورة إلى غير مخصص',
  'moveDialog.moved': 'تم نقل الفاتورة',
  'moveDialog.moveError': 'فشل نقل الفاتورة',
  'moveDialog.chooseHelp':
    'اختر ملف عميل لهذه الفاتورة. اختر "غير مخصص" لإزالتها من أي ملف عميل.',
  'moveDialog.selectPlaceholder': 'اختر ملف عميل',
  'moveDialog.unassigned': 'غير مخصص',
  'moveDialog.moveInvoice': 'نقل الفاتورة',
  'firm.enterNameError': 'يرجى إدخال اسم الشركة',
  'firm.saveError': 'فشل حفظ اسم الشركة',
  'firm.tooLong': 'يجب ألا يتجاوز اسم الشركة 255 حرفًا',
  'firm.renamed': 'تمت إعادة تسمية الشركة إلى',
  'firm.welcomeTitle': 'مرحبًا! لنقم بإعداد شركتك',
  'firm.welcomeDesc':
    'أدخل اسم شركتك. سيظهر هذا في تقارير الامتثال والفواتير ودعوات الفريق.',
  'firm.nameLabel': 'اسم الشركة',
  'firm.namePlaceholder': 'مثال: شركاء التدقيق الكويتيون',
  'firm.changeLater': 'يمكنك تغيير هذا لاحقًا من إعدادات الشركة.',
  'newClient.created': 'تم إنشاء ملف العميل',
  'newClient.createError': 'فشل إنشاء ملف العميل',
  'newClient.title': 'ملف عميل جديد',
  'newClient.description':
    'أنشئ ملف عميل جديد لتجميع الفواتير. يمكنك إعادة تسميته أو حذفه لاحقًا.',
  'newClient.nameLabel': 'اسم العميل',
  'newClient.namePlaceholder': 'مثال: شركة الجزيرة للتجارة',
  'newClient.notesLabel': 'ملاحظات (اختياري)',
  'newClient.notesPlaceholder': 'وصف قصير أو مرجع',
  'newClient.create': 'إنشاء ملف العميل',
  'newClient.creating': 'جارٍ الإنشاء…',
  'firm.description':
    'أدخل اسم شركتك. سيظهر هذا في تقارير الامتثال والفواتير وعمليات التصدير.',
  'firm.saving': 'جارٍ الحفظ…',
  'firm.continue': 'المتابعة إلى لوحة التحكم',
  'newClient.nameRequired': 'اسم العميل مطلوب',
  'usage.clientFileAllowance': 'مخصصات ملفات العملاء',
  'usage.annualPlan': 'الخطة السنوية',
  'usage.clientFiles': 'ملفات العملاء',
  'usage.remaining': 'ملف عميل متبقٍ',
  'usage.atLimit':
    'لقد استخدمت جميع ملفات العملاء المتاحة في خطتك. تواصل مع الدعم لإضافة المزيد.',
  'net.positive': 'موجب',
  'net.negative': 'سالب',
  'net.zero': 'صفر',
  'clientFiles.heading': 'ملفات العملاء',
  'clientFiles.subtitle':
    'اسحب البطاقات لإعادة الترتيب. انقر على البطاقة لفتح مساحة العمل الخاصة بها.',
  'clientFiles.newClientFile': 'ملف عميل جديد',
  'clientFiles.credit': 'دائن',
  'clientFiles.debit': 'مدين',
  'clientFiles.net': 'صافي',
  'clientFiles.markComplete': 'تعليم كمكتمل',
  'clientFiles.markIncomplete': 'تعليم كغير مكتمل',
  'clientFiles.completeBadge': 'مكتمل',
  'drop.dragDrop': 'اسحب وأفلت الفواتير هنا',
  'drop.fileTypes': 'PDF أو JPG أو PNG — حتى 10 ميجابايت لكل ملف',
  'unassigned.heading': 'فواتير غير مخصصة',
  'unassigned.subtitle': 'فواتير لم يتم نقلها إلى ملف عميل بعد',
  'unassigned.searchPlaceholder':
    'البحث بالمورد أو المشتري أو رقم الفاتورة أو الفئة أو رقم السجل التجاري',
  'status.completed': 'مكتمل',
  'status.pending': 'قيد الانتظار',
  'status.processing': 'جارٍ المعالجة',
  'table.vendor': 'المورد',
  'table.invoiceNumber': 'رقم الفاتورة',
  'table.date': 'التاريخ',
  'table.category': 'الفئة',
  'table.confidenceCheck': 'فحص الثقة',
  'table.mociCompliance': 'امتثال وزارة التجارة',
  'table.status': 'الحالة',
  'table.actions': 'الإجراءات',
  'clientFiles.invoicesCount': 'فاتورة',
  'clientFiles.invoiceCount': 'فاتورة',
  'clientFiles.emptyTitle': 'لا توجد ملفات عملاء بعد',
  'clientFiles.emptyBody':
    'أنشئ أول ملف عميل لبدء تجميع الفواتير حسب العميل.',
  'clientFiles.loadError': 'فشل تحميل ملفات العملاء',
  'clientFiles.orderSaveError': 'تعذر حفظ الترتيب الجديد',
  'clientFiles.toggleError': 'تعذر تحديث حالة الإكمال',
  'clientFiles.toastMarked': 'تم تعليم "{name}" كمكتمل',
  'clientFiles.toastReopened': 'تم إعادة فتح "{name}"',
  'invDetail.title': 'تفاصيل الفاتورة',
  'invDetail.back': 'العودة إلى الفواتير',
  'invDetail.edit': 'تعديل',
  'invDetail.save': 'حفظ',
  'invDetail.cancel': 'إلغاء',
  'invDetail.viewOriginal': 'عرض الأصل',
  'invDetail.reExtract': 'إعادة الاستخراج',
  'invDetail.exportInvoice': 'تصدير الفاتورة',
  'invDetail.confidenceScore': 'درجة الثقة',
  'invDetail.mociScore': 'درجة وزارة التجارة',
  'invDetail.status': 'الحالة',
  'invDetail.invoiceDate': 'تاريخ الفاتورة',
  'invDetail.extractedFields': 'الحقول المستخرجة',
  'invDetail.section.vendor': 'المورد',
  'invDetail.section.buyer': 'المشتري',
  'invDetail.section.invoice': 'الفاتورة',
  'invDetail.section.financial': 'المالية',
  'invDetail.section.category': 'الفئة',
  'invDetail.field.vendorName': 'اسم المورد',
  'invDetail.field.vendorAddress': 'عنوان المورد',
  'invDetail.field.crNumber': 'رقم السجل التجاري',
  'invDetail.field.vendorContact': 'معلومات التواصل',
  'invDetail.field.buyerName': 'اسم المشتري',
  'invDetail.field.buyerAddress': 'عنوان المشتري',
  'invDetail.field.invoiceNumber': 'رقم الفاتورة',
  'invDetail.field.poNumber': 'رقم أمر الشراء',
  'invDetail.field.invoiceDate': 'تاريخ الفاتورة',
  'invDetail.field.dueDate': 'تاريخ الاستحقاق',
  'invDetail.field.paymentTerms': 'شروط الدفع',
  'invDetail.field.currency': 'العملة',
  'invDetail.field.subtotal': 'المجموع الجزئي',
  'invDetail.field.totalAmount': 'المبلغ الإجمالي',
  'invDetail.field.debitCredit': 'مدين/دائن',
  'invDetail.field.paymentMethod': 'طريقة الدفع',
  'invDetail.field.paymentStatus': 'حالة الدفع',
  'pm.bankTransfer': 'تحويل بنكي',
  'pm.cash': 'نقداً',
  'pm.creditCard': 'بطاقة ائتمان',
  'pm.cheque': 'شيك',
  'pm.other': 'أخرى',
  'ps.pending': 'قيد الانتظار',
  'ps.paid': 'مدفوع',
  'ps.overdue': 'متأخر',
  'ps.partial': 'جزئي',
  'lineItems.heading': 'بنود الفاتورة',
  'lineItems.add': 'إضافة بند',
  'lineItems.description': 'الوصف',
  'lineItems.qty': 'الكمية',
  'lineItems.unitPrice': 'سعر الوحدة',
  'lineItems.total': 'الإجمالي',
  'lineItems.subtotal': 'مجموع البنود',
  'lineItems.syncToTotal': 'مزامنة مع حقل المبلغ الإجمالي',
  'confidence.heading': 'فحص الثقة',
  'confidence.subtitle': 'درجة ثقة الاستخراج لكل حقل',
  'confidence.high': 'عالية',
  'confidence.medium': 'متوسطة',
  'confidence.low': 'منخفضة',
  'confidence.highLabel': 'ثقة عالية',
  'confidence.mediumLabel': 'ثقة متوسطة',
  'confidence.lowLabel': 'ثقة منخفضة',
  'mociBlock.heading': 'امتثال وزارة التجارة',
  'mociBlock.subtitle': 'متطلبات وزارة التجارة والصناعة الكويتية',
  'mociBlock.compliant': 'متوافق',
  'mociBlock.partiallyCompliant': 'متوافق جزئياً',
  'mociBlock.nonCompliant': 'غير متوافق',
  'mociBlock.disclaimer':
    'لم يتم التحقق من صحة رقم السجل التجاري في السجل الرسمي',
  'toast.changesSaved': 'تم حفظ التغييرات',
  'firmAdmin.title': 'لوحة تحكم مدير الشركة',
  'firmAdmin.subtitle': 'جاهزية التقديم وإدارة الفريق على مستوى الشركة',
  'firmAdmin.reports': 'التقارير',
  'firmAdmin.firmSettings': 'إعدادات الشركة',
  'firmAdmin.refresh': 'تحديث',
  'firmAdmin.stat.invoicesMonth': 'إجمالي ملفات العملاء',
  'firmAdmin.stat.activeUsers': 'المستخدمون النشطون هذا الشهر',
  'firmAdmin.stat.avgInvoicesPerUser': 'جاهز للتقديم',
  'firmAdmin.stat.avgMoci': 'غير جاهز بعد',
  'firmAdmin.perf.heading': 'أداء الفريق',
  'firmAdmin.perf.subtitle':
    'الفواتير المعالجة لكل عضو في الفريق هذا الشهر',
  'range.daily': 'يومي',
  'range.weekly': 'أسبوعي',
  'range.monthly': 'شهري',
  'firmAdmin.moci.heading': 'امتثال وزارة التجارة لكل عضو',
  'firmAdmin.moci.subtitle':
    'متوسط درجة وزارة التجارة لكل عضو في الفريق (0-10)',
  'firmAdmin.moci.strong': 'قوي',
  'firmAdmin.moci.moderate': 'متوسط',
  'firmAdmin.moci.weak': 'ضعيف',
  'firmAdmin.team.heading': 'إدارة الفريق',
  'firmAdmin.team.invite': 'دعوة عضو',
  'team.col.name': 'الاسم',
  'team.col.email': 'البريد الإلكتروني',
  'team.col.role': 'الدور',
  'team.col.usage': 'الاستخدام هذا الشهر',
  'team.col.avgCompliance': 'متوسط الامتثال',
  'team.col.lastLogin': 'آخر تسجيل دخول',
  'team.col.actions': 'الإجراءات',
  'role.admin': 'مدير',
  'role.member': 'عضو',
  'action.edit': 'تعديل',
  'action.remove': 'إزالة',
  'alert.approachingLimit': 'يقترب من الحد المسموح',
  'alert.atLimit': 'وصل إلى الحد المسموح',
  'firmSettings.title': 'إعدادات الشركة',
  'firmSettings.firmName': 'اسم الشركة',
  'firmSettings.plan': 'الخطة',
  'firmSettings.standard': 'معياري',
  'firmSettings.perUserLimit': 'حد الفواتير لكل مستخدم',
  'firmSettings.save': 'حفظ',
  'firmSettings.cancel': 'إلغاء',
  'platformAdmin.title': 'إدارة المنصة',
  'platformAdmin.subtitle': 'الإدارة العليا للمنصة',
  'platformAdmin.stat.totalFirms': 'إجمالي الشركات',
  'platformAdmin.stat.totalUsers': 'إجمالي المستخدمين',
  'platformAdmin.stat.invoicesMonth': 'فواتير هذا الشهر',
  'platformAdmin.stat.mrr': 'الإيراد الشهري المتكرر',
  'platformAdmin.invites.heading': 'دعوات الشركات',
  'platformAdmin.invites.addFirm': 'إضافة شركة',
  'platformAdmin.invites.col.firmName': 'اسم الشركة',
  'platformAdmin.invites.col.inviteeEmail': 'البريد الإلكتروني',
  'platformAdmin.invites.col.tier': 'الفئة',
  'platformAdmin.invites.col.status': 'الحالة',
  'platformAdmin.invites.col.expires': 'ينتهي في',
  'platformAdmin.invites.col.actions': 'الإجراءات',
  'invite.status.pending': 'قيد الانتظار',
  'invite.status.accepted': 'مقبول',
  'invite.status.expired': 'منتهي',
  'invite.copyLink': 'نسخ الرابط',
  'invite.revoke': 'إلغاء',
  'platformAdmin.firms.heading': 'نظرة عامة على الشركات',
  'platformAdmin.firms.col.users': 'المستخدمون',
  'platformAdmin.firms.col.invoicesMonth': 'الفواتير (الشهر)',
  'platformAdmin.firms.col.tier': 'الفئة',
  'platformAdmin.firms.col.mrr': 'الإيراد الشهري',
  'platformAdmin.firms.col.created': 'تاريخ الإنشاء',
  'platformAdmin.firms.edit': 'تعديل',
  'platformAdmin.firms.manage': 'إدارة',
  'platformAdmin.users.heading': 'إدارة المستخدمين',
  'platformAdmin.users.searchPlaceholder':
    'البحث عن المستخدمين بالبريد الإلكتروني',
  'platformAdmin.users.col.email': 'البريد الإلكتروني',
  'platformAdmin.users.col.name': 'الاسم',
  'platformAdmin.users.col.firm': 'الشركة',
  'platformAdmin.users.col.role': 'الدور',
  'platformAdmin.users.col.superAdmin': 'مدير عام',
  'platformAdmin.users.makeMember': 'تعيين كعضو',
  'platformAdmin.users.revokeSa': 'إلغاء صلاحية المدير العام',
  'demo.tab.accountant': 'عرض المحاسب',
  'demo.tab.firmAdmin': 'عرض مدير الشركة',
  'demo.heading': 'شاهد QaydReady في العمل',
  'demo.subtitle': 'استكشف الواجهة التي سيستخدمها فريقك بالضبط',
  'demo.watermark.badge': 'وضع العرض التوضيحي — بيانات تجريبية',
  'demo.watermark.text': 'عرض توضيحي',
  'demo.netLegend.label': 'مفتاح الصافي:',
  'demo.netLegend.positive': 'موجب',
  'demo.netLegend.negative': 'سالب',
  'demo.netLegend.zero': 'صفر',
  'demo.clientFiles.title': 'ملفات العملاء',
  'demo.clientFiles.subtitle':
    'اسحب البطاقات لإعادة الترتيب. انقر على بطاقة لفتح مساحة العمل المخصصة لها، أو ضع علامة "مكتمل" عند الانتهاء.',
  'demo.clientFiles.newClient': 'ملف عميل جديد',
  'demo.dropzone.title': 'اسحب وأفلت الفواتير هنا',
  'demo.dropzone.subtitle': 'PDF أو JPG أو PNG — حتى 10 ميجابايت لكل ملف.',
  'demo.unassigned.title': 'الفواتير غير المخصصة',
  'demo.unassigned.subtitle':
    'الفواتير التي لم يتم نقلها إلى ملف عميل بعد.',
  'demo.card.invoiceCount': '{count} فاتورة',
  'demo.card.complete': 'مكتمل',
  'demo.card.markComplete': 'وضع علامة مكتمل',
  'demo.card.markIncomplete': 'وضع علامة غير مكتمل',
  'demo.card.credit': 'دائن',
  'demo.card.debit': 'مدين',
  'demo.card.net': 'الصافي',

  // ── Dashboard visual rebuild (Aug 2026) — Arabic ────────────────────────
  'dashboard.newClientFile': 'ملف عميل جديد',
  'dashboard.uploadTrialBalance': 'استيراد البيانات المالية',
  'dashboard.summary.totalClients': 'إجمالي ملفات العملاء',
  'dashboard.summary.qaydReady': 'جاهز لقيد',
  'dashboard.summary.qaydPending': 'قيد الانتظار',
  'dashboard.needsAttention.title': 'يحتاج إلى اهتمام',
  'dashboard.needsAttention.subtitle': 'حقول لا تزال ناقصة في ملفات عملائك.',
  'dashboard.needsAttention.col.client': 'ملف العميل',
  'dashboard.needsAttention.col.section': 'القسم',
  'dashboard.needsAttention.col.missing': 'الحقل الناقص',
  'dashboard.needsAttention.col.action': 'الإجراء',
  'dashboard.needsAttention.open': 'فتح',
  'dashboard.needsAttention.allReady': 'جميع ملفات العملاء جاهزة لقيد.',
  'dashboard.needsAttention.loading': 'جارٍ تحميل الحقول الناقصة…',
  'dashboard.section.entity': 'معلومات الكيان',
  'dashboard.section.income': 'قائمة الدخل',
  'dashboard.section.balance': 'قائمة المركز المالي',
  'dashboard.section.cash': 'قائمة التدفقات النقدية',
  'dashboard.section.notes': 'الإيضاحات',
  'dashboard.field.reporting_entity_name': 'اسم الكيان المُبلِّغ',
  'dashboard.field.commercial_registration_number': 'رقم السجل التجاري',
  'dashboard.field.audit_firm_name': 'اسم مكتب التدقيق',
  'dashboard.field.auditor_name': 'اسم المدقق',
  'dashboard.field.fiscal_year_start_date': 'تاريخ بداية السنة المالية',
  'dashboard.field.fiscal_year_end_date': 'تاريخ نهاية السنة المالية',
  'dashboard.field.revenue': 'الإيرادات',
  'dashboard.field.cost_of_sales': 'تكلفة المبيعات',
  'dashboard.field.distribution_costs': 'تكاليف التوزيع',
  'dashboard.field.administrative_expenses': 'المصاريف الإدارية',
  'dashboard.field.trade_receivables': 'الذمم المدينة التجارية وغيرها',
  'dashboard.field.cash': 'النقد وما في حكمه',
  'dashboard.field.trade_payables': 'الذمم الدائنة التجارية وغيرها',
  'dashboard.field.issued_capital': 'رأس المال المُصدَر',
  'dashboard.field.cash_from_customers': 'المتحصلات النقدية من العملاء',
  'dashboard.field.cash_beginning': 'النقد في بداية الفترة',
  'dashboard.field.basis_of_preparation': 'أساس الإعداد',
  'dashboard.field.ifrs_compliance': 'بيان الالتزام بالمعايير الدولية IFRS',
  'readiness.openClientFile': 'فتح ملف العميل',
  'readiness.qaydReady': 'جاهز لقيد',
  'readiness.qaydPending': 'قيد الانتظار',
  'readiness.requiredFields': 'حقول مطلوبة',
  'readiness.groupEntity': 'الكيان',
  'readiness.groupIncome': 'الدخل',
  'readiness.groupBalance': 'المركز المالي',
  'readiness.groupCash': 'النقد',
  'readiness.groupNotes': 'الإيضاحات',

  // ── QaydReady demo (readiness view) — Arabic ─────────────────────────────
  // Dashboard
  'demo.dashboard.title': 'لوحة التحكم',
  'demo.dashboard.subtitle': 'نظّم ملفات عملائك وجهّز إقرارات قيد',
  'demo.dashboard.clientFiles': 'ملفات العملاء',
  'demo.summary.totalClients': 'إجمالي ملفات العملاء',
  'demo.summary.qaydReady': 'جاهز لقيد',
  'demo.summary.pending': 'قيد الانتظار',
  'demo.badge.ready': 'جاهز لقيد',
  'demo.badge.pending': 'قيد الانتظار',
  'demo.badge': 'وضع العرض — بيانات تجريبية',
  'demo.backToSite': 'العودة إلى الموقع',
  'demo.tabs.accountant': 'عرض المحاسب',
  'demo.tabs.firmAdmin': 'عرض مدير المكتب',
  'demo.actions.refresh': 'تحديث',
  'demo.actions.uploadTb': 'استيراد البيانات المالية',
  'demo.card.fye': 'نهاية السنة المالية',
  'demo.card.fields': 'حقول مطلوبة',
  'demo.card.entity': 'الكيان',
  'demo.card.income': 'الدخل',
  'demo.card.balance': 'المركز المالي',
  'demo.card.cash': 'التدفقات النقدية',
  'demo.card.notes': 'الإيضاحات',

  // Client file view — header + stat tiles
  'demo.detail.back': 'العودة إلى لوحة التحكم',
  'demo.stat.readiness': 'الجاهزية',
  'demo.stat.entityInfo': 'معلومات الكيان',
  'demo.stat.statements': 'القوائم المالية',
  'demo.stat.notes': 'الإيضاحات',

  // Client file view — tabs
  'demo.detail.tab.entity': 'معلومات الكيان',
  'demo.detail.tab.income': 'قائمة الدخل',
  'demo.detail.tab.balance': 'قائمة المركز المالي',
  'demo.detail.tab.cash': 'قائمة التدفقات النقدية',
  'demo.detail.tab.equity': 'قائمة التغيرات في حقوق الملكية',
  'demo.detail.tab.notes': 'الإيضاحات',
  'demo.detail.tab.xbrl': 'إنشاء ملف XBRL',

  // Entity Information tab — the 6 required XBRL entity fields
  'demo.entity.title': 'معلومات الكيان',
  'demo.entity.fields': 'حقول مطلوبة',
  'demo.entity.entityName': 'اسم الكيان المُبلِّغ',
  'demo.entity.crNumber': 'رقم السجل التجاري',
  'demo.entity.auditFirm': 'اسم مكتب التدقيق',
  'demo.entity.auditorName': 'اسم المدقق',
  'demo.entity.fyStart': 'بداية السنة المالية',
  'demo.entity.fyEnd': 'نهاية السنة المالية',

  // Trial balance importer (Income Statement tab)
  'demo.tb.title': 'رفع ميزان المراجعة',
  'demo.tb.subtitle': 'أفلت ملف ميزان مراجعة بصيغة .xlsx أو .csv لتعبئة حقول قائمة الدخل تلقائياً.',
  'demo.tb.button': 'اختر ملفاً',

  // Income Statement rows
  'demo.income.revenue': 'الإيرادات',
  'demo.income.cogs': 'تكلفة البضاعة المباعة',
  'demo.income.opex': 'المصاريف التشغيلية',
  'demo.income.netIncome': 'صافي الدخل',

  // Balance Sheet rows
  'demo.balance.assets': 'إجمالي الأصول',
  'demo.balance.liabilities': 'إجمالي الالتزامات',
  'demo.balance.equity': 'إجمالي حقوق الملكية',
  'demo.balance.cash': 'النقد وما في حكمه',

  // Cash Flows rows
  'demo.cash.operating': 'النقد من العمليات التشغيلية',
  'demo.cash.netChange': 'صافي التغير في النقد',

  // Equity tab placeholder
  'demo.equity.placeholder': 'يتم اشتقاق قائمة التغيرات في حقوق الملكية تلقائياً من قائمة الدخل والمركز المالي.',

  // Notes tab
  'demo.notes.policies': 'السياسات المحاسبية',
  'demo.notes.related': 'معاملات الأطراف ذات العلاقة',
  'demo.notes.empty': 'لم يتم توفيرها بعد.',

  // Generic value placeholder
  'demo.value.missing': 'غير متوفر',

  // XBRL generation tab
  'demo.xbrl.readyTitle': 'جاهز لإنشاء ملف XBRL',
  'demo.xbrl.pendingTitle': 'حقول مطلوبة ناقصة',
  'demo.xbrl.readyBody': 'جميع الحقول الثمانية عشر المطلوبة متوفرة. أنشئ حزمة XBRL لتقديمها عبر قيد.',
  'demo.xbrl.pendingBody': 'حقلاً جاهزة. أكمل الحقول المتبقية قبل إنشاء ملف XBRL.',
  'demo.xbrl.button': 'إنشاء حزمة XBRL',

  // Firm admin view
  'demo.firm.title': 'نظرة عامة على المكتب',
  'demo.firm.subtitle': 'جاهزية الفريق عبر جميع ملفات العملاء.',
  'demo.firm.teamSize': 'أعضاء الفريق',
  'demo.firm.filesReady': 'ملفات العملاء الجاهزة',
  'demo.firm.readyRate': 'جاهزية المكتب',
  'demo.firm.team': 'أعضاء الفريق',
  'demo.firm.col.name': 'الاسم',
  'demo.firm.col.role': 'الدور',
  'demo.firm.col.progress': 'الملفات الجاهزة',
  'demo.firm.col.rate': 'النسبة',
};

const DICTS: Record<Lang, Dict> = { en: EN, ar: AR };

function applyLangToDocument(lang: Lang) {
  if (typeof document === 'undefined') return;
  const html = document.documentElement;
  html.setAttribute('lang', lang);
  html.setAttribute('dir', lang === 'ar' ? 'rtl' : 'ltr');
  if (lang === 'ar') {
    html.classList.add('lang-ar');
  } else {
    html.classList.remove('lang-ar');
  }
}

function readInitialLang(): Lang {
  if (typeof window === 'undefined') return 'en';
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (stored === 'ar' || stored === 'en') return stored;
    // Legacy key from InvoiceIQ era — migrate silently.
    const legacy = window.localStorage.getItem('invoiceiq.lang');
    if (legacy === 'ar' || legacy === 'en') {
      window.localStorage.setItem(STORAGE_KEY, legacy);
      return legacy;
    }
  } catch {
    // ignore localStorage access errors
  }
  return 'en';
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readInitialLang());

  useEffect(() => {
    applyLangToDocument(lang);
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const dict = DICTS[lang];
      if (dict && Object.prototype.hasOwnProperty.call(dict, key)) {
        return dict[key];
      }
      if (Object.prototype.hasOwnProperty.call(EN, key)) return EN[key];
      return fallback ?? key;
    },
    [lang]
  );

  const value = useMemo<I18nContextValue>(
    () => ({
      lang,
      setLang,
      t,
      isRTL: lang === 'ar',
    }),
    [lang, setLang, t]
  );

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>');
  }
  return ctx;
}

if (typeof document !== 'undefined') {
  applyLangToDocument(readInitialLang());
}