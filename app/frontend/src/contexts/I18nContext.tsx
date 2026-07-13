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

const STORAGE_KEY = 'invoiceiq.lang';

/** English dictionary — acts as the canonical keys + fallback copy. */
const EN: Dict = {
  // Header / nav (common)
  'nav.howItWorks': 'How It Works',
  'nav.features': 'Features',
  'nav.pricing': 'Pricing',
  'nav.demo': 'Demo',
  'nav.dashboard': 'My Dashboard',
  'nav.firmAdmin': 'Firm Admin',
  'nav.platformAdmin': 'Platform Admin',
  'nav.signOut': 'Sign Out',
  'nav.signIn': 'Sign In',
  'nav.login': 'Login',
  'nav.signUp': 'Sign Up',

  // Landing — hero
  'landing.heroLabel': 'Built for Kuwaiti accounting firms',
  'landing.heroHeadline': 'Financial Compliance. Automated.',
  'landing.heroSubtext':
    'AI extracts data from Arabic and English invoices and financial documents, prepares complete IFRS financial statements, runs automatic MOCI compliance checks, and generates Qayd-ready XBRL files — all in one platform built exclusively for Kuwait.',
  'landing.requestDemo': 'Request a Demo',
  'landing.seeItInAction': 'See It In Action',
  'landing.trustLine':
    'Built exclusively for Kuwait — MOCI and Qayd compliant by design.',

  // Landing — XBRL hero card (replaces the legacy invoice extraction card).
  // The new card shows a Generate XBRL Filing readiness summary with five
  // progress bars, one per IFRS statement.
  'heroXbrl.header': 'Generate XBRL Filing',
  'heroXbrl.readinessLabel': 'Readiness Summary',
  'heroXbrl.readinessScore': '85/100',
  'heroXbrl.qaydReady': 'QAYD READY',
  'heroXbrl.income': 'Income Statement',
  'heroXbrl.balance': 'Balance Sheet',
  'heroXbrl.cashflows': 'Cash Flows',
  'heroXbrl.equity': 'Equity',
  'heroXbrl.notes': 'Notes',
  'heroXbrl.button': 'Generate XBRL File',

  // Landing — hero card
  'heroCard.extractionComplete': 'AI EXTRACTION COMPLETE',
  'heroCard.completed': 'Completed',
  'heroCard.vendor': 'Vendor',
  'heroCard.invoiceNumber': 'Invoice #',
  'heroCard.date': 'Date',
  'heroCard.amount': 'Amount',
  'heroCard.category': 'Category',
  'heroCard.crNumber': 'CR Number',
  'heroCard.buyer': 'Buyer',
  'heroCard.paymentTerms': 'Payment Terms',
  'heroCard.lineItems': 'Line Items',
  'heroCard.status': 'Status',
  'heroCard.mociCompliant': '9/10 MOCI Compliant',
  'heroCard.highConfidence': 'High Confidence — 94%',
  'heroCard.crDisclaimer':
    'CR number not validated against the official registry',

  // Landing — stats strip
  'stat.fineLabel': 'Maximum MOCI fine per violation',
  'stat.autoCheckLabel':
    'Complete IFRS financial statements prepared per client file',
  'stat.accuracyLabel': 'AI extraction accuracy on Kuwait financial documents',
  'stat.qaydValue': 'Jan 2027',
  'stat.qaydLabel':
    'Qayd XBRL filing becomes mandatory for all Kuwait entities',

  // Landing — How It Works (4 steps from document to Qayd-ready filing)
  'how.heading': 'How It Works',
  'how.subtitle':
    'Four steps from document to Qayd-ready XBRL filing',
  'how.step1Title': 'Upload Documents',
  'how.step1Text':
    'Drag and drop invoices, trial balances, financial statement PDFs, or Excel schedules — Arabic, English, or bilingual.',
  'how.step2Title': 'AI Extracts & Maps',
  'how.step2Text':
    'AI reads every field and maps figures to the correct IFRS taxonomy tags.',
  'how.step3Title': 'Review & Complete',
  'how.step3Text':
    'Review extracted data, complete remaining fields, and run MOCI compliance checks.',
  'how.step4Title': 'Generate XBRL & Submit',
  'how.step4Text':
    'Generate a complete IFRS-tagged XBRL instance document for direct submission to Qayd.',

  // Landing — Features
  'features.heading': 'Everything your firm needs',
  'features.aiExtraction': 'AI Invoice Extraction',
  'features.mociCompliance': 'MOCI Compliance Check',
  'features.clientFiles': 'Client Files',
  'features.firmAdmin': 'Firm Admin Dashboard',
  'features.exportAnywhere': 'Export Anywhere',
  'features.softCapAlerts': 'Soft Cap Alerts',
  'features.duplicateDetection': 'Duplicate Detection',
  'features.qaydXbrl': 'Qayd XBRL Filing',
  'features.qaydXbrlBody':
    'Generate a complete XBRL instance document covering all five statements with correct ifrs-full taxonomy tags. Readiness scored out of 100 before every export.',
  'features.fsModule': 'Financial Statements Module',
  'features.fsModuleBody':
    'Prepare all five IFRS financial statements per client file — Income Statement, Balance Sheet, Cash Flows, Equity, and Notes — with AI-assisted data extraction from uploaded documents.',

  // Landing — MOCI section
  'moci.sectionHeading':
    'MOCI requirements are tightening. Are your clients\u2019 invoices ready?',
  'moci.fine': 'Maximum fine per violation',
  'moci.automatic': 'Automatic — compliance check on every invoice',
  'moci.retention': 'Mandatory invoice retention',
  'moci.cta': 'See It In Action',

  // MOCI checklist
  'moci.chk.arabic': 'Arabic present as primary language',
  'moci.chk.sellerMoci': 'Seller MOCI registration number present',
  'moci.chk.buyerName': 'Buyer full name present',
  'moci.chk.buyerAddress': 'Buyer address present',
  'moci.chk.invoiceDate': 'Invoice date present',
  'moci.chk.itemized': 'Itemized product descriptions present',
  'moci.chk.quantity': 'Quantity present',
  'moci.chk.pricing': 'Price per item and total in KWD present',
  'moci.chk.uniqueNumber': 'Unique invoice number present',
  'moci.chk.delivery': 'Delivery date present',
  'moci.chk.xbrlReady': 'Qayd XBRL readiness — instance document generated',

  // MOCI warning tooltips
  'moci.warn.sellerMoci': 'Seller MOCI registration number missing',
  'moci.warn.buyerName': 'Buyer full name missing',
  'moci.warn.buyerAddress': 'Buyer address missing',
  'moci.warn.invoiceDate': 'Invoice date missing',
  'moci.warn.delivery': 'Delivery date missing',
  'moci.warn.invoiceNumber': 'Invoice number missing',
  'moci.warn.itemized': 'Itemized descriptions missing',
  'moci.warn.kwdPricing': 'KWD pricing missing',

  // Built for Kuwait
  'builtFor.heading': 'Built for Kuwait. Not adapted to it.',
  'builtFor.genericTools': 'Generic Global Tools',

  // Contact
  'contact.heading': 'Get in Touch',
  'contact.subtitle':
    'Interested in InvoiceIQ for your firm? Send us a message and we\u2019ll reach out.',
  'contact.fullName': 'Full Name',
  'contact.email': 'Email Address',
  'contact.firmName': 'Firm Name',
  'contact.phone': 'Phone Number',
  'contact.message': 'Message',
  'contact.send': 'Send Message',
  'contact.success': 'We\u2019ll be in touch within 24 hours',

  // Final CTA
  'finalCta.heading': 'Ready to file with Qayd?',
  'finalCta.button': 'Request a Demo',

  // Dashboard
  'dashboard.title': 'Dashboard',
  'dashboard.subtitle': 'Upload, organize, and review your invoices',
  'dashboard.uploadInvoice': 'Upload Invoice',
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
  // Export columns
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
  // Common
  'common.cancel': 'Cancel',
  'common.save': 'Save',
  'common.delete': 'Delete',
  'common.edit': 'Edit',
  'common.close': 'Close',
  'common.viewDetails': 'View details',
  'common.more': 'More',
  'common.loading': 'Loading...',
  // Client file confirm
  'clientFiles.reopenQuestion': 'Reopen this client file?',
  'clientFiles.markCompleteQuestion': 'Mark this client file as complete?',
  'clientFiles.reopen': 'Reopen',
  // Move to client dialog
  'moveDialog.loadClientsError': 'Failed to load client files',
  'moveDialog.movedUnassigned': 'Invoice moved to Unassigned',
  'moveDialog.moved': 'Invoice moved',
  'moveDialog.moveError': 'Failed to move invoice',
  'moveDialog.chooseHelp':
    'Choose a client file for this invoice. Select "Unassigned" to remove it from any client file.',
  'moveDialog.selectPlaceholder': 'Select a client file',
  'moveDialog.unassigned': 'Unassigned',
  'moveDialog.moveInvoice': 'Move Invoice',
  // Firm onboarding
  'firm.enterNameError': 'Please enter a firm name',
  'firm.saveError': 'Failed to save firm name',
  'firm.tooLong': 'Firm name must be 255 characters or fewer',
  'firm.renamed': 'Firm renamed to',
  'firm.description':
    "Enter your firm's name. This will appear on compliance reports, invoices, and exports.",
  'firm.saving': 'Saving…',
  'firm.continue': 'Continue to Dashboard',
  'firm.welcomeTitle': "Welcome! Let's set up your firm",
  'firm.welcomeDesc':
    "Enter your firm's name. This will appear on compliance reports, invoices, and team invitations.",
  'firm.nameLabel': 'Firm Name',
  'firm.namePlaceholder': 'e.g. Al-Kuwait Audit Partners',
  'firm.changeLater': 'You can change this later from Firm Settings.',
  // New client file dialog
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
  'newClient.creating': 'Creating…',

  'usage.monthlyUsage': 'MONTHLY USAGE',
  'usage.premium': 'Premium',
  'usage.invoicesThisMonth': 'invoices this month',
  'usage.used': 'used',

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
  'drop.fileTypes': 'PDF, JPG, or PNG — up to 10 MB per file',

  'unassigned.heading': 'Unassigned Invoices',
  'unassigned.subtitle':
    'Invoices not yet moved into a client file',
  'unassigned.searchPlaceholder':
    'Search by vendor, buyer, invoice #, category, or CR',

  'status.completed': 'completed',
  'status.pending': 'pending',
  'status.processing': 'processing',

  // Invoice table headers (dashboard + detail shared)
  'table.vendor': 'Vendor',
  'table.invoiceNumber': 'Invoice #',
  'table.date': 'Date',
  'table.category': 'Category',
  'table.confidenceCheck': 'Confidence Check',
  'table.mociCompliance': 'MOCI Compliance',
  'table.status': 'Status',
  'table.actions': 'Actions',

  // Client files extras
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

  // Invoice detail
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

  // Firm Admin
  'firmAdmin.title': 'Firm Admin Dashboard',
  'firmAdmin.subtitle':
    'Firm-wide invoice analytics and team management',
  'firmAdmin.reports': 'Reports',
  'firmAdmin.firmSettings': 'Firm Settings',
  'firmAdmin.refresh': 'Refresh',

  'firmAdmin.stat.invoicesMonth': 'Invoices This Month',
  'firmAdmin.stat.activeUsers': 'Active Users This Month',
  'firmAdmin.stat.avgInvoicesPerUser': 'Avg Invoices Per User',
  'firmAdmin.stat.avgMoci': 'Avg MOCI Compliance This Month',

  'firmAdmin.perf.heading': 'Team Performance',
  'firmAdmin.perf.subtitle':
    'Invoices processed per team member this month',
  'range.daily': 'Daily',
  'range.weekly': 'Weekly',
  'range.monthly': 'Monthly',

  'firmAdmin.moci.heading': 'MOCI Compliance by Member',
  'firmAdmin.moci.subtitle':
    'Average MOCI score per team member (0-10)',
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

  // Firm settings
  'firmSettings.title': 'Firm Settings',
  'firmSettings.firmName': 'Firm Name',
  'firmSettings.plan': 'Plan',
  'firmSettings.standard': 'Standard',
  'firmSettings.perUserLimit': 'Per-User Invoice Limit',
  'firmSettings.save': 'Save',
  'firmSettings.cancel': 'Cancel',

  // Platform admin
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
  'platformAdmin.users.searchPlaceholder':
    'Search users by email',
  'platformAdmin.users.col.email': 'Email',
  'platformAdmin.users.col.name': 'Name',
  'platformAdmin.users.col.firm': 'Firm',
  'platformAdmin.users.col.role': 'Role',
  'platformAdmin.users.col.superAdmin': 'Super Admin',
  'platformAdmin.users.makeMember': 'Make member',
  'platformAdmin.users.revokeSa': 'Revoke SA',

  // Demo page
  'demo.tab.accountant': 'Accountant View',
  'demo.tab.firmAdmin': 'Firm Admin View',
  'demo.heading': 'See InvoiceIQ in Action',
  'demo.subtitle':
    'Explore the exact interface your team will use',
  'demo.watermark.badge': 'DEMO MODE — Sample Data',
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
  'demo.dropzone.subtitle': 'PDF, JPG, or PNG — up to 10MB each.',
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

  // Landing — extra keys for full page translation
  'landing.heroHeadline1': 'Financial Compliance.',
  'landing.heroHeadline2': 'Statements.',
  'landing.heroHeadline3': 'Automated.',
  'heroCard.processing': 'Processing',
  'heroCard.total': 'Total',
  'heroCard.line1': 'Bookkeeping Services',
  'heroCard.line2': 'Financial Statement Preparation',
  'heroCard.line3': 'Accounts Payable Management',
  'heroCard.vendorValue': 'Al Khaleej Professional Services W.L.L',
  'heroCard.buyerValue': 'Gulf Trading Partners W.L.L',
  'heroCard.paymentTermsValue': 'Net 30',
  'heroCard.categoryValue': 'Professional Services',
  'heroCard.statusValue': 'Processed',
  'heroCard.lineItemsValue': '3 items extracted',

  'how.step3TextFull':
    'Review extracted data, complete any remaining fields, run MOCI compliance checks, and verify your balance sheet balances before filing.',
  'how.step2TextFull':
    'Our AI reads every field and maps figures directly to the correct IFRS taxonomy tags across all five financial statements — automatically.',
  'how.step1TextFull':
    'Drag and drop invoices, trial balances, financial statement PDFs, or Excel schedules — Arabic, English, or bilingual. Up to 10MB each.',
  'how.step4TextFull':
    'Generate a complete IFRS-tagged XBRL instance document covering all five statements, ready for direct submission to the Qayd portal by January 2027.',

  'features.subtitle':
    'Designed around how Kuwait accounting firms actually work.',
  'features.aiExtractionBody':
    'Extracts all fields from Arabic and English B2B invoices in seconds. Vendor, buyer, CR number, line items, totals in KWD.',
  'features.mociBody':
    'Automatic 10-point MOCI compliance check on every invoice uploaded. Flags missing fields before they become violations.',
  'features.clientFilesBody':
    'Organise invoices by client. Track Credit, Debit, and Net per file. Mark files complete at month end.',
  'features.firmAdminBody':
    'Supervise team performance, MOCI compliance scores, and usage in real time.',
  'features.exportBody':
    'Export to CSV, Excel, or PDF with UTF-8 Arabic encoding. Compatible with QuickBooks, Zoho Books, Tally Prime, Odoo, and any accounting software your firm already uses.',
  'features.softCapBody':
    'Automatic alerts as accountants approach their monthly invoice limit. Flagged by name in the firm admin dashboard.',
  'features.duplicateDetectionBody':
    'Automatically flags invoices with matching vendor, number, and date — catches double entries before they create reconciliation problems.',
  'features.previewVendor': 'Vendor',
  'features.previewAmount': 'Amount',
  'features.previewMoci': 'MOCI',
  'features.previewVendorValue': 'Al Saqr Trading Co. W.L.L',

  'moci.headingLine1': 'MOCI Compliance Is Tightening.',
  'moci.headingLine2': 'Are Your Clients\u2019 Invoices Ready?',
  'moci.bigFine': 'KWD 10,000',
  'moci.bigAutomatic': 'Automatic',
  'moci.bigRetention': '5 Years',
  'moci.smallFine': 'Maximum fine per MOCI violation',
  'moci.smallAutomatic':
    'Compliance check on every invoice \u2014 no manual trigger',
  'moci.smallRetention': 'Mandatory invoice retention required by MOCI',
  'moci.paragraph':
    'Kuwait\u2019s Ministry of Commerce and Industry requires all businesses to maintain invoices meeting strict mandatory standards \u2014 Arabic as primary language, seller registration number, itemized descriptions, KWD pricing, and more. InvoiceIQ checks every invoice against all MOCI requirements automatically the moment it is uploaded, flags gaps before they become violations, and generates compliance reports ready for client delivery or MOCI inspection.',

  'moci.list.arabicPrimary': 'Arabic as primary language',
  'moci.list.sellerCr': 'Seller name & CR number',
  'moci.list.buyerCr': 'Buyer name & CR number',
  'moci.list.uniqueNumber': 'Unique sequential invoice number',
  'moci.list.invoiceDate': 'Invoice date',
  'moci.list.itemized': 'Itemised line descriptions',
  'moci.list.quantity': 'Quantity per line item',
  'moci.list.unitPrice': 'Unit price in KWD (3 decimals)',
  'moci.list.lineTotal': 'Line total & grand total in KWD',
  'moci.list.paymentTerms': 'Payment terms & due date',
  'moci.list.xbrlReady':
    'Qayd XBRL readiness — instance document exportable for MOCI submission',

  'builtFor.subtitle':
    'Global tools were built for Western markets. InvoiceIQ was built from the ground up for Kuwait\u2019s business environment, language, and regulations.',
  'builtFor.generic1': 'No Arabic primary support',
  'builtFor.generic2': 'Built for Western regulations',
  'builtFor.generic3': 'Prices in USD with foreign payment methods',
  'builtFor.generic4': 'No knowledge of Kuwait\u2019s compliance laws',
  'builtFor.generic5': 'Generic customer support from abroad',
  'builtFor.generic6': 'No understanding of KWD invoice format',
  'builtFor.generic7': 'No complete IFRS financial statements module',
  'builtFor.generic8': 'No Qayd XBRL instance document generation',
  'builtFor.iiq1': 'Arabic and English bilingual extraction',
  'builtFor.iiq2': 'Built specifically for MOCI requirements',
  'builtFor.iiq3': 'Priced in KWD with local payment',
  'builtFor.iiq4': 'Full Kuwait compliance guidance built in',
  'builtFor.iiq5':
    'Local Kuwait support that understands your market',
  'builtFor.iiq6': 'KWD format with 3 decimal places as required',
  'builtFor.iiq7':
    'Complete IFRS financial statements module (5 statements)',
  'builtFor.iiq8':
    'Qayd XBRL instance document generation',

  'whatRead.heading': 'What InvoiceIQ Can Read',
  'whatRead.subtitle':
    'Our AI is optimised for the financial documents Kuwait accounting firms actually work with.',
  'whatRead.pdfTitle': 'PDF Invoices',
  'whatRead.pdfBody':
    'Printed and digital PDF invoices extracted with 90-95% accuracy',
  'whatRead.imageTitle': 'Invoice Images',
  'whatRead.imageBody':
    'JPG and PNG photos of invoices taken by phone or scanner',
  'whatRead.screenshotTitle': 'Screenshots',
  'whatRead.screenshotBody':
    'Screenshots of digital invoices and billing portals',
  'whatRead.arabicTitle': 'Arabic Invoices',
  'whatRead.arabicBody':
    'Arabic, English, and bilingual invoices fully supported',
  'whatRead.scannedTitle': 'Scanned Documents',
  'whatRead.scannedBody':
    'Scanned paper invoices converted to structured data',
  'whatRead.trialBalanceTitle': 'Trial Balances',
  'whatRead.trialBalanceBody':
    'Excel and PDF trial balances extracted and mapped to IFRS line items automatically.',
  'whatRead.fsTitle': 'Financial Statements',
  'whatRead.fsBody':
    'Existing financial statement PDFs read and mapped to the correct IFRS taxonomy fields for XBRL tagging.',
  'whatRead.disclaimer':
    'Accuracy figures are based on standard printed invoices. Complex layouts, low image quality, or unusual formats may require manual review of extracted fields.',

  'firms.heading': 'Built for Accounting Firms',
  'firms.subtitle':
    'InvoiceIQ is built exclusively for Kuwait accounting firms. From invoice processing to complete IFRS financial statement preparation and Qayd XBRL filing — every feature is designed around how your team actually works.',
  'firms.bullet1':
    'AI extraction of Arabic and English invoices and financial documents in seconds',
  'firms.bullet2':
    'Complete IFRS financial statements — Income Statement, Balance Sheet, Cash Flows, Equity, and Notes — prepared per client file',
  'firms.bullet3':
    'Automatic MOCI compliance check on every invoice uploaded',
  'firms.bullet4':
    'Qayd XBRL export — complete instance document covering all 5 statements, ready for January 2027 mandatory filing',
  'firms.bullet5':
    'Firm admin dashboard — monitor team performance, MOCI compliance, and client XBRL readiness in real time',
  'firms.bullet6':
    'Export to CSV, Excel, or PDF — compatible with QuickBooks, Zoho Books, Tally Prime, Odoo, and your existing workflow',
  'firms.bullet7':
    'Automatic duplicate invoice detection — flags double entries instantly',
  'firms.bullet8':
    '5-year invoice archive maintained automatically for MOCI inspection readiness',

  'contact.eyebrow': 'Get in Touch',
  'contact.messageSent': '\u2713 Message Sent',

  'finalCta.subtitle':
    'InvoiceIQ prepares your complete IFRS financial statements and generates Qayd-ready XBRL files — before January 2027.',

  'footer.copyright': '\u00a9 2026 InvoiceIQ. All rights reserved.',

  // Pricing section — single premium offer (not a comparison table)
  'pricing.heading': 'One Plan. Everything Included.',
  'pricing.subtitle':
    'One plan built for accounting firms in Kuwait. Everything included — no surprises, no add-ons.',
  'pricing.platformFeeLabel': 'PLATFORM FEE',
  'pricing.priceMain': 'KWD 200',
  'pricing.priceMainPeriod': '/ month',
  'pricing.priceSecondary': '+ KWD 33 per user / month',
  'pricing.feature.unlimitedInvoices': 'Unlimited invoices',
  'pricing.feature.fiveStatements': 'All 5 IFRS financial statements',
  'pricing.feature.qaydXbrl': 'Qayd XBRL filing',
  'pricing.feature.firmAdmin': 'Firm admin dashboard',
  'pricing.billingNote': 'Billed annually \u00b7 Wire transfer \u00b7 Annual contract',
  'pricing.cta': 'Request a Demo',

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
    'Entity information incomplete — please complete all required fields',
  'xbrl.readiness.pending':
    'Complete all required fields across the 5 statements to generate your XBRL file',
  'xbrl.map.heading': 'IFRS Taxonomy Mapping',
  'xbrl.map.subtitle':
    'Your invoice data mapped to IFRS XBRL tags for Qayd submission',
  'xbrl.map.col.item': 'Financial Item',
  'xbrl.map.col.source': 'InvoiceIQ Source',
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
  'xbrl.ready.almostReady': 'Almost Ready — complete missing fields',
  'xbrl.ready.almost': 'Almost Ready — complete missing fields',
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
  'xbrl.history.periodMissing': '—',

  // Financial Statements module — section headings, line items, computed rows
  'fs.loading': 'Loading financial statements…',
  'fs.tab.income': 'Income Statement',
  'fs.tab.balance': 'Balance Sheet',
  'fs.tab.cashflows': 'Cash Flows',
  'fs.tab.equity': 'Equity',
  'fs.tab.notes': 'Notes',
  'fs.tab.generate': 'Generate XBRL',
  'fs.income.title': 'Statement of Profit or Loss and Other Comprehensive Income',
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
  // Computed row labels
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
  // Save buttons
  'fs.save.income': 'Save Income Statement',
  'fs.save.balance': 'Save Balance Sheet',
  'fs.save.cash': 'Save Cash Flows',
  'fs.save.equity': 'Save Equity',
  'fs.save.notes': 'Save Notes',
  'fs.balance.matches': 'Total Assets = Total Equity and Liabilities.',
  'fs.balance.mismatch': 'Balance sheet does not balance.',
  // Equity table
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
  // Notes fields
  'fs.notes.basis': 'Basis of preparation',
  'fs.notes.goingConcern': 'Going concern statement',
  'fs.notes.ifrs': 'IFRS compliance statement',
  'fs.notes.policies': 'Significant accounting policies',
  'fs.notes.related': 'Related party transactions',
  'fs.notes.contingent': 'Contingent liabilities',
  'fs.notes.events': 'Events after reporting period',
  // Readiness summary
  'fs.readiness.heading': 'Readiness Summary',
  'fs.readiness.subtitle': 'Completion across the 5 IFRS statements',
  'fs.readiness.qaydReady': 'QAYD READY',
  'fs.readiness.qaydPending': 'QAYD PENDING',
  'fs.readiness.fieldsComplete': '{filled}/{total} fields complete',
  // Save toasts
  'fs.toast.loadFailed': 'Failed to load saved financial statements',
  'fs.toast.saved': '{label} saved',
  'fs.toast.saveFailed': 'Failed to save {label}',
  'fs.label.incomeStatement': 'Income statement',
  'fs.label.balanceSheet': 'Balance sheet',
  'fs.label.cashFlows': 'Cash flows',
  'fs.label.equity': 'Statement of changes in equity',
  'fs.label.notes': 'Notes',
  // Income line items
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
  // Balance sheet line items
  'fs.li.ppe': 'Property, plant and equipment',
  'fs.li.investmentProperty': 'Investment property',
  'fs.li.intangibles': 'Intangible assets',
  'fs.li.goodwill': 'Goodwill',
  'fs.li.investmentsAssociates': 'Investments in associates',
  'fs.li.otherFinancialNc': 'Other financial assets — non-current',
  'fs.li.deferredTaxAssets': 'Deferred tax assets',
  'fs.li.inventories': 'Inventories',
  'fs.li.tradeReceivables': 'Trade and other receivables',
  'fs.li.cash': 'Cash and cash equivalents',
  'fs.li.otherCurrentAssets': 'Other current assets',
  'fs.li.financialLiabNc': 'Financial liabilities — non-current',
  'fs.li.deferredTaxLiab': 'Deferred tax liabilities',
  'fs.li.provisionsNc': 'Provisions — non-current',
  'fs.li.tradePayables': 'Trade and other payables',
  'fs.li.financialLiabC': 'Financial liabilities — current',
  'fs.li.currentTaxLiab': 'Current tax liabilities',
  'fs.li.provisionsC': 'Provisions — current',
  'fs.li.issuedCapital': 'Issued capital',
  'fs.li.retainedEarnings': 'Retained earnings',
  'fs.li.otherReserves': 'Other reserves',
  // Cash flow line items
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
  // Conflict prompt
  'fsExtract.conflictTitle':
    'Extracted value differs from invoice data — which should be used?',
  'fsExtract.invoice': 'Invoice',
  'fsExtract.extracted': 'Extracted',
  'fsExtract.keepInvoice': 'Keep Invoice Data',
  'fsExtract.useExtracted': 'Use Extracted Value',
  'fs.aria.tabs': 'Financial statement sections',

  // XBRL Validation Report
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

  // Financial Statements Summary (Generate XBRL tab — replaces the
  // legacy IFRS Taxonomy Mapping table + Readiness Check).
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

/** Arabic dictionary — copy from the user spec. */
const AR: Dict = {
  // Header / nav
  'nav.howItWorks': 'كيف يعمل',
  'nav.features': 'المميزات',
  'nav.pricing': 'الأسعار',
  'nav.demo': 'عرض توضيحي',
  'nav.dashboard': 'لوحة التحكم',
  'nav.firmAdmin': 'الإدارة',
  'nav.platformAdmin': 'الإدارة',
  'nav.signOut': 'تسجيل الخروج',
  'nav.signIn': 'تسجيل الدخول',
  'nav.login': 'تسجيل الدخول',
  'nav.signUp': 'إنشاء حساب',

  // Landing — hero
  'landing.heroLabel': 'مبني لشركات المحاسبة في الكويت',
  'landing.heroHeadline': 'الامتثال المالي. بشكل آلي.',
  'landing.heroSubtext':
    'يستخرج الذكاء الاصطناعي البيانات من الفواتير والمستندات المالية بالعربية والإنجليزية، ويُعدّ القوائم المالية الكاملة وفق IFRS، ويُجري فحوصات الامتثال لوزارة التجارة تلقائياً، وينشئ ملفات XBRL جاهزة لمنصة قيد — كل ذلك في منصة واحدة مبنية حصرياً للكويت.',
  'landing.requestDemo': 'طلب عرض توضيحي',
  'landing.seeItInAction': 'شاهده بنفسك',
  'landing.trustLine':
    'مبني حصرياً للكويت — متوافق مع وزارة التجارة ومنصة قيد بالتصميم.',

  // Hero XBRL card (replaces invoice extraction card)
  'heroXbrl.header': 'إنشاء ملف XBRL',
  'heroXbrl.readinessLabel': 'ملخص الجاهزية',
  'heroXbrl.readinessScore': '85/100',
  'heroXbrl.qaydReady': 'جاهز لقيد',
  'heroXbrl.income': 'قائمة الدخل',
  'heroXbrl.balance': 'قائمة المركز المالي',
  'heroXbrl.cashflows': 'التدفقات النقدية',
  'heroXbrl.equity': 'حقوق الملكية',
  'heroXbrl.notes': 'الإيضاحات',
  'heroXbrl.button': 'إنشاء ملف XBRL',

  // Hero card
  'heroCard.extractionComplete': 'اكتمل الاستخراج بالذكاء الاصطناعي',
  'heroCard.completed': 'مكتمل',
  'heroCard.vendor': 'المورد',
  'heroCard.invoiceNumber': 'رقم الفاتورة',
  'heroCard.date': 'التاريخ',
  'heroCard.amount': 'المبلغ',
  'heroCard.category': 'الفئة',
  'heroCard.crNumber': 'رقم السجل التجاري',
  'heroCard.buyer': 'المشتري',
  'heroCard.paymentTerms': 'شروط الدفع',
  'heroCard.lineItems': 'بنود الفاتورة',
  'heroCard.status': 'الحالة',
  'heroCard.mociCompliant': '9/10 متوافق مع وزارة التجارة',
  'heroCard.highConfidence': 'ثقة عالية — 94%',
  'heroCard.crDisclaimer':
    'لم يتم التحقق من صحة رقم السجل التجاري في السجل الرسمي',

  // Stats
  'stat.fineLabel': 'الحد الأقصى لغرامة وزارة التجارة لكل مخالفة',
  'stat.autoCheckLabel':
    'قوائم مالية كاملة وفق IFRS تُعدّ لكل ملف عميل',
  'stat.accuracyLabel': 'دقة استخراج الذكاء الاصطناعي على المستندات المالية الكويتية',
  'stat.qaydValue': 'يناير 2027',
  'stat.qaydLabel':
    'يصبح تقديم XBRL عبر منصة قيد إلزامياً لجميع المنشآت الكويتية',

  // How it works (4 steps)
  'how.heading': 'كيف يعمل',
  'how.subtitle': 'أربع خطوات من المستند إلى ملف XBRL جاهز لمنصة قيد',
  'how.step1Title': 'رفع المستندات',
  'how.step1Text':
    'اسحب وأفلت الفواتير وموازين المراجعة وملفات PDF/Excel للقوائم المالية — عربي أو إنجليزي أو ثنائي اللغة.',
  'how.step2Title': 'استخراج وتعيين بالذكاء الاصطناعي',
  'how.step2Text':
    'يقرأ الذكاء الاصطناعي كل حقل ويعيّن الأرقام إلى وسوم تصنيف IFRS الصحيحة.',
  'how.step3Title': 'مراجعة وإكمال',
  'how.step3Text':
    'راجع البيانات المستخرجة، أكمل الحقول المتبقية، وشغّل فحوصات الامتثال لوزارة التجارة.',
  'how.step4Title': 'إنشاء XBRL والتقديم',
  'how.step4Text':
    'أنشئ مستند XBRL كاملاً موسوماً وفق IFRS للتقديم المباشر إلى منصة قيد.',

  // Features
  'features.heading': 'كل ما تحتاجه شركتك',
  'features.aiExtraction': 'استخراج الفواتير بالذكاء الاصطناعي',
  'features.mociCompliance': 'فحص الامتثال لوزارة التجارة',
  'features.clientFiles': 'ملفات العملاء',
  'features.firmAdmin': 'لوحة تحكم مدير الشركة',
  'features.exportAnywhere': 'التصدير لأي مكان',
  'features.softCapAlerts': 'تنبيهات حد الاستخدام',
  'features.duplicateDetection': 'كشف الفواتير المكررة',
  'features.qaydXbrl': 'تصدير XBRL لمنصة قيد',
  'features.qaydXbrlBody':
    'أنشئ مستندات XBRL متوافقة لكل ملف عميل. جاهزة للتقديم المباشر عبر بوابة قيد التابعة لوزارة التجارة.',

  // MOCI section
  'moci.sectionHeading':
    'متطلبات وزارة التجارة تشتد. هل فواتير عملائك جاهزة؟',
  'moci.fine': 'الحد الأقصى للغرامة لكل مخالفة',
  'moci.automatic': 'تلقائي — فحص الامتثال على كل فاتورة',
  'moci.retention': '5 سنوات — الاحتفاظ الإلزامي بالفواتير',
  'moci.cta': 'شاهده بنفسك',

  // MOCI checklist
  'moci.chk.arabic': 'اللغة العربية كلغة أساسية',
  'moci.chk.sellerMoci': 'رقم تسجيل المورد في وزارة التجارة',
  'moci.chk.buyerName': 'الاسم الكامل للمشتري',
  'moci.chk.buyerAddress': 'عنوان المشتري',
  'moci.chk.invoiceDate': 'تاريخ الفاتورة',
  'moci.chk.itemized': 'وصف تفصيلي للمنتجات',
  'moci.chk.quantity': 'الكمية',
  'moci.chk.pricing': 'السعر لكل بند والمجموع بالدينار الكويتي',
  'moci.chk.uniqueNumber': 'رقم فاتورة فريد',
  'moci.chk.delivery': 'تاريخ التسليم',
  'moci.chk.xbrlReady': 'جاهزية XBRL لمنصة قيد — تم إنشاء المستند',

  // MOCI warnings
  'moci.warn.sellerMoci': 'رقم تسجيل المورد في وزارة التجارة مفقود',
  'moci.warn.buyerName': 'الاسم الكامل للمشتري مفقود',
  'moci.warn.buyerAddress': 'عنوان المشتري مفقود',
  'moci.warn.invoiceDate': 'تاريخ الفاتورة مفقود',
  'moci.warn.delivery': 'تاريخ التسليم مفقود',
  'moci.warn.invoiceNumber': 'رقم الفاتورة مفقود',
  'moci.warn.itemized': 'الأوصاف التفصيلية مفقودة',
  'moci.warn.kwdPricing': 'التسعير بالدينار الكويتي مفقود',

  // Built for Kuwait
  'builtFor.heading': 'مبني للكويت. لم يُكيَّف لها.',
  'builtFor.genericTools': 'أدوات عالمية عامة',

  // Contact
  'contact.heading': 'تواصل معنا',
  'contact.subtitle':
    'هل أنت مهتم بـ InvoiceIQ لشركتك؟ أرسل لنا رسالة وسنتواصل معك.',
  'contact.fullName': 'الاسم الكامل',
  'contact.email': 'البريد الإلكتروني',
  'contact.firmName': 'اسم الشركة',
  'contact.phone': 'رقم الهاتف',
  'contact.message': 'الرسالة',
  'contact.send': 'إرسال الرسالة',
  'contact.success': 'سنتواصل معك خلال 24 ساعة',

  // Final CTA
  'finalCta.heading': 'هل أنت مستعد لأتمتة فواتيرك؟',
  'finalCta.button': 'طلب عرض توضيحي',

  // Dashboard
  'dashboard.title': 'لوحة التحكم',
  'dashboard.subtitle': 'رفع وتنظيم ومراجعة فواتيرك',
  'dashboard.uploadInvoice': 'رفع فاتورة',
  'clientDetail.backToDashboard': 'العودة للوحة التحكم',
  'clientDetail.dropTitle': 'اسحب وأفلت الفواتير لـ {clientName}',
  'clientDetail.dropTitleFallback': 'اسحب وأفلت الفواتير لهذا العميل',
  'clientDetail.dropSubtitle': 'سيتم تعيين الفواتير المرفوعة مباشرة لهذا الملف.',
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
  // Export columns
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
  // Common
  'common.cancel': 'إلغاء',
  'common.save': 'حفظ',
  'common.delete': 'حذف',
  'common.edit': 'تعديل',
  'common.close': 'إغلاق',
  'common.viewDetails': 'عرض التفاصيل',
  'common.more': 'المزيد',
  'common.loading': 'جارٍ التحميل...',
  // Client file confirm
  'clientFiles.reopenQuestion': 'إعادة فتح ملف العميل هذا؟',
  'clientFiles.markCompleteQuestion': 'تعليم ملف العميل هذا كمكتمل؟',
  'clientFiles.reopen': 'إعادة فتح',
  // Move to client dialog
  'moveDialog.loadClientsError': 'فشل تحميل ملفات العملاء',
  'moveDialog.movedUnassigned': 'تم نقل الفاتورة إلى غير مخصص',
  'moveDialog.moved': 'تم نقل الفاتورة',
  'moveDialog.moveError': 'فشل نقل الفاتورة',
  'moveDialog.chooseHelp':
    'اختر ملف عميل لهذه الفاتورة. اختر "غير مخصص" لإزالتها من أي ملف عميل.',
  'moveDialog.selectPlaceholder': 'اختر ملف عميل',
  'moveDialog.unassigned': 'غير مخصص',
  'moveDialog.moveInvoice': 'نقل الفاتورة',
  // Firm onboarding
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
  // New client file dialog
  'newClient.nameRequired': 'اسم العميل مطلوب',

  'usage.monthlyUsage': 'الاستخدام الشهري',
  'usage.premium': 'مميز',
  'usage.invoicesThisMonth': 'فاتورة هذا الشهر',
  'usage.used': 'مستخدم',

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

  // Invoice table headers (dashboard + detail shared)
  'table.vendor': 'المورد',
  'table.invoiceNumber': 'رقم الفاتورة',
  'table.date': 'التاريخ',
  'table.category': 'الفئة',
  'table.confidenceCheck': 'فحص الثقة',
  'table.mociCompliance': 'امتثال وزارة التجارة',
  'table.status': 'الحالة',
  'table.actions': 'الإجراءات',

  // Client files extras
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

  // Invoice detail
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

  // Firm admin
  'firmAdmin.title': 'لوحة تحكم مدير الشركة',
  'firmAdmin.subtitle': 'تحليلات الفواتير وإدارة الفريق على مستوى الشركة',
  'firmAdmin.reports': 'التقارير',
  'firmAdmin.firmSettings': 'إعدادات الشركة',
  'firmAdmin.refresh': 'تحديث',

  'firmAdmin.stat.invoicesMonth': 'فواتير هذا الشهر',
  'firmAdmin.stat.activeUsers': 'المستخدمون النشطون هذا الشهر',
  'firmAdmin.stat.avgInvoicesPerUser': 'متوسط الفواتير لكل مستخدم',
  'firmAdmin.stat.avgMoci': 'متوسط امتثال وزارة التجارة هذا الشهر',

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

  // Firm settings
  'firmSettings.title': 'إعدادات الشركة',
  'firmSettings.firmName': 'اسم الشركة',
  'firmSettings.plan': 'الخطة',
  'firmSettings.standard': 'معياري',
  'firmSettings.perUserLimit': 'حد الفواتير لكل مستخدم',
  'firmSettings.save': 'حفظ',
  'firmSettings.cancel': 'إلغاء',

  // Platform admin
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

  // Demo
  'demo.tab.accountant': 'عرض المحاسب',
  'demo.tab.firmAdmin': 'عرض مدير الشركة',
  'demo.heading': 'شاهد InvoiceIQ في العمل',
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

  // Landing — extra keys
  'landing.heroHeadline1': 'الامتثال المالي.',
  'landing.heroHeadline2': 'القوائم المالية.',
  'landing.heroHeadline3': 'بشكل آلي.',
  'heroCard.processing': 'جارٍ المعالجة',
  'heroCard.total': 'الإجمالي',
  'heroCard.line1': 'خدمات مسك الدفاتر',
  'heroCard.line2': 'إعداد القوائم المالية',
  'heroCard.line3': 'إدارة الحسابات الدائنة',
  'heroCard.vendorValue': 'شركة الخليج للخدمات المهنية',
  'heroCard.buyerValue': 'شركة شركاء الخليج للتجارة',
  'heroCard.paymentTermsValue': 'صافي 30 يوم',
  'heroCard.categoryValue': 'خدمات مهنية',
  'heroCard.statusValue': 'تمت المعالجة',
  'heroCard.lineItemsValue': 'تم استخراج 3 بنود',

  'how.step3TextFull':
    'عدّل أي حقل، راجع تقرير امتثال وزارة التجارة، وصدّر إلى CSV أو Excel أو PDF بترميز UTF-8 للعربية. متوافق مع جميع منصات المحاسبة الرئيسية المستخدمة في الكويت.',
  'how.step2TextFull':
    'يقرأ الذكاء الاصطناعي كل حقل — المورد والمشتري ورقم السجل التجاري والمبالغ والبنود وتاريخ الفاتورة — ويهيكلها فوراً.',
  'how.step1TextFull':
    'اسحب وأفلت فواتير PDF أو JPG أو PNG — عربي أو إنجليزي أو ثنائي اللغة. حتى 10 ميجابايت لكل ملف.',

  'features.subtitle':
    'مصممة وفق طريقة عمل شركات المحاسبة الكويتية فعلياً.',
  'features.aiExtractionBody':
    'يستخرج جميع الحقول من فواتير B2B العربية والإنجليزية في ثوانٍ. المورد والمشتري ورقم السجل التجاري والبنود والإجماليات بالدينار الكويتي.',
  'features.mociBody':
    'فحص تلقائي من 10 نقاط لامتثال وزارة التجارة على كل فاتورة مرفوعة. يشير إلى الحقول المفقودة قبل أن تصبح مخالفات.',
  'features.clientFilesBody':
    'نظّم الفواتير حسب العميل. تتبع الدائن والمدين والصافي لكل ملف. علّم الملفات كمكتملة في نهاية الشهر.',
  'features.firmAdminBody':
    'أشرف على أداء الفريق ودرجات امتثال وزارة التجارة والاستخدام في الوقت الفعلي.',
  'features.exportBody':
    'صدّر إلى CSV أو Excel أو PDF بترميز UTF-8 للعربية. متوافق مع QuickBooks و Zoho Books و Tally Prime و Odoo وأي برنامج محاسبة تستخدمه شركتك.',
  'features.softCapBody':
    'تنبيهات تلقائية عند اقتراب المحاسبين من حدّهم الشهري للفواتير. يتم الإشارة إليهم بالاسم في لوحة تحكم مدير الشركة.',
  'features.duplicateDetectionBody':
    'يشير تلقائياً إلى الفواتير التي تتطابق في المورد والرقم والتاريخ — يكتشف الإدخالات المكررة قبل أن تسبب مشاكل في التسوية.',
  'features.previewVendor': 'المورد',
  'features.previewAmount': 'المبلغ',
  'features.previewMoci': 'وزارة التجارة',
  'features.previewVendorValue': 'شركة الصقر للتجارة ذ.م.م',

  'moci.headingLine1': 'متطلبات وزارة التجارة تشتد.',
  'moci.headingLine2': 'هل فواتير عملائك جاهزة؟',
  'moci.bigFine': 'KWD 10,000',
  'moci.bigAutomatic': 'تلقائي',
  'moci.bigRetention': '5 سنوات',
  'moci.smallFine': 'الحد الأقصى للغرامة لكل مخالفة',
  'moci.smallAutomatic':
    'فحص الامتثال على كل فاتورة — بدون تفعيل يدوي',
  'moci.smallRetention': 'الاحتفاظ الإلزامي بالفواتير المطلوب من وزارة التجارة',
  'moci.paragraph':
    'تشترط وزارة التجارة والصناعة الكويتية على جميع الشركات الاحتفاظ بفواتير تستوفي معايير إلزامية صارمة — اللغة العربية كلغة أساسية ورقم تسجيل البائع والأوصاف التفصيلية والتسعير بالدينار الكويتي وأكثر. يتحقق InvoiceIQ من كل فاتورة مقابل جميع متطلبات وزارة التجارة تلقائياً لحظة رفعها، ويشير إلى الثغرات قبل أن تصبح مخالفات، وينشئ تقارير امتثال جاهزة للتسليم للعميل أو التفتيش من وزارة التجارة.',

  'moci.list.arabicPrimary': 'العربية كلغة أساسية',
  'moci.list.sellerCr': 'اسم البائع ورقم السجل التجاري',
  'moci.list.buyerCr': 'اسم المشتري ورقم السجل التجاري',
  'moci.list.uniqueNumber': 'رقم فاتورة فريد متسلسل',
  'moci.list.invoiceDate': 'تاريخ الفاتورة',
  'moci.list.itemized': 'أوصاف تفصيلية للبنود',
  'moci.list.quantity': 'الكمية لكل بند',
  'moci.list.unitPrice': 'سعر الوحدة بالدينار الكويتي (3 منازل عشرية)',
  'moci.list.lineTotal': 'إجمالي البند والمجموع الكلي بالدينار الكويتي',
  'moci.list.paymentTerms': 'شروط الدفع وتاريخ الاستحقاق',
  'moci.list.xbrlReady':
    'جاهزية XBRL لمنصة قيد — مستند قابل للتصدير لتقديمه لوزارة التجارة',

  'builtFor.subtitle':
    'تم بناء الأدوات العالمية للأسواق الغربية. أما InvoiceIQ فقد بُني من الصفر لبيئة الأعمال الكويتية ولغتها وأنظمتها.',
  'builtFor.generic1': 'لا دعم أساسي للعربية',
  'builtFor.generic2': 'مبني للأنظمة الغربية',
  'builtFor.generic3': 'الأسعار بالدولار الأمريكي بطرق دفع أجنبية',
  'builtFor.generic4': 'لا معرفة بقوانين الامتثال الكويتية',
  'builtFor.generic5': 'دعم عملاء عام من الخارج',
  'builtFor.generic6': 'لا فهم لتنسيق فاتورة الدينار الكويتي',
  'builtFor.iiq1': 'استخراج ثنائي اللغة عربي وإنجليزي',
  'builtFor.iiq2': 'مبني خصيصاً لمتطلبات وزارة التجارة',
  'builtFor.iiq3': 'التسعير بالدينار الكويتي مع الدفع المحلي',
  'builtFor.iiq4': 'إرشادات الامتثال الكويتية الكاملة مدمجة',
  'builtFor.iiq5':
    'دعم محلي كويتي يفهم سوقك',
  'builtFor.iiq6': 'تنسيق الدينار الكويتي بـ 3 منازل عشرية كما هو مطلوب',

  'whatRead.heading': 'ما يمكن لـ InvoiceIQ قراءته',
  'whatRead.subtitle':
    'الذكاء الاصطناعي لدينا محسّن لتنسيقات الفواتير المهنية المستخدمة في الشركات الكويتية.',
  'whatRead.pdfTitle': 'فواتير PDF',
  'whatRead.pdfBody':
    'فواتير PDF المطبوعة والرقمية مع دقة استخراج 90-95٪',
  'whatRead.imageTitle': 'صور الفواتير',
  'whatRead.imageBody':
    'صور JPG و PNG للفواتير الملتقطة بالهاتف أو الماسح الضوئي',
  'whatRead.screenshotTitle': 'لقطات الشاشة',
  'whatRead.screenshotBody':
    'لقطات شاشة للفواتير الرقمية وبوابات الفواتير',
  'whatRead.arabicTitle': 'فواتير عربية',
  'whatRead.arabicBody':
    'فواتير عربية وإنجليزية وثنائية اللغة مدعومة بالكامل',
  'whatRead.scannedTitle': 'مستندات ممسوحة',
  'whatRead.scannedBody':
    'فواتير ورقية ممسوحة ضوئياً محوّلة إلى بيانات منظمة',
  'whatRead.disclaimer':
    'أرقام الدقة تستند إلى الفواتير المطبوعة القياسية. قد تتطلب التخطيطات المعقدة أو جودة الصورة المنخفضة أو التنسيقات غير المعتادة مراجعة يدوية للحقول المستخرجة.',

  'firms.heading': 'مبني لشركات المحاسبة',
  'firms.subtitle':
    'تم بناء InvoiceIQ حصرياً لمعالجة فواتير B2B في شركات المحاسبة الكويتية. كل ميزة مصممة وفق طريقة عمل فريقك فعلياً — ملفات العملاء، والإشراف على الفريق، وامتثال وزارة التجارة، وعمليات تصدير منظمة ونظيفة.',
  'firms.bullet1':
    'استخراج فواتير B2B العربية والإنجليزية بالذكاء الاصطناعي في ثوانٍ',
  'firms.bullet2':
    'فحص تلقائي لامتثال وزارة التجارة على كل فاتورة مرفوعة',
  'firms.bullet3':
    'ملفات العملاء — نظّم الفواتير حسب العميل، تتبع الدائن والمدين والصافي لكل ملف',
  'firms.bullet4':
    'لوحة تحكم مدير الشركة — مراقبة أداء الفريق والامتثال في الوقت الفعلي',
  'firms.bullet5':
    'صدّر إلى CSV أو Excel أو PDF — يتكامل مباشرة مع QuickBooks و Zoho Books و Tally Prime و Odoo وسير عملك الحالي.',
  'firms.bullet6':
    'أرشيف فواتير مدته 5 سنوات يتم الاحتفاظ به تلقائياً للاستعداد لتفتيش وزارة التجارة',
  'firms.bullet7':
    'كشف تلقائي للفواتير المكررة — يشير إلى الإدخالات المزدوجة فوراً قبل أن تُسجَّل في سجلاتك',
  'firms.bullet8':
    'تصدير XBRL لمنصة قيد — أنشئ مستندات XBRL متوافقة لكل ملف عميل، جاهزة للتقديم المباشر إلى وزارة التجارة بحلول يناير 2027.',

  'contact.eyebrow': 'تواصل معنا',
  'contact.messageSent': '\u2713 تم إرسال الرسالة',

  'finalCta.subtitle':
    'مبني خصيصاً لشركات المحاسبة الكويتية. ابدأ أتمتة سير عمل فواتيرك اليوم.',

  'footer.copyright': '\u00a9 2026 InvoiceIQ. جميع الحقوق محفوظة.',

  // Pricing section — single premium offer (not a comparison table)
  'pricing.heading': 'خطة واحدة. كل شيء مشمول.',
  'pricing.subtitle':
    'خطة واحدة مصممة لشركات المحاسبة في الكويت. كل شيء مشمول — بدون مفاجآت أو إضافات.',
  'pricing.platformFeeLabel': 'رسوم المنصة',
  'pricing.priceMain': '200 د.ك',
  'pricing.priceMainPeriod': '/ شهر',
  'pricing.priceSecondary': '+ 33 د.ك لكل مستخدم / شهر',
  'pricing.feature.unlimitedInvoices': 'فواتير غير محدودة',
  'pricing.feature.fiveStatements': 'جميع القوائم المالية الخمس وفق IFRS',
  'pricing.feature.qaydXbrl': 'تقديم XBRL لمنصة قيد',
  'pricing.feature.firmAdmin': 'لوحة تحكم مدير الشركة',
  'pricing.billingNote': 'الفوترة سنوياً \u00b7 تحويل بنكي \u00b7 عقد سنوي',
  'pricing.cta': 'طلب عرض توضيحي',

  // XBRL Export module
  'xbrl.tabs.invoices': 'الفواتير',
  'xbrl.tabs.xbrl': 'تصدير XBRL',
  'xbrl.entity.heading': 'معلومات المنشأة',
  'xbrl.entity.name': 'اسم المنشأة المُبلِّغة',
  'xbrl.entity.auditFirm': 'اسم شركة التدقيق',
  'xbrl.entity.cr': 'رقم السجل التجاري',
  'xbrl.entity.auditor': 'اسم المدقق',
  'xbrl.entity.fiscalStart': 'تاريخ بداية السنة المالية',
  'xbrl.entity.fiscalEnd': 'تاريخ نهاية السنة المالية',
  'xbrl.entity.standard': 'المعيار المحاسبي',
  'xbrl.entity.currency': 'عملة التقرير',
  'xbrl.entity.edit': 'تعديل',
  'xbrl.entity.save': 'حفظ',
  'xbrl.entity.saving': 'جارٍ الحفظ...',
  'xbrl.entity.cancel': 'إلغاء',
  'xbrl.entity.saved': 'تم حفظ معلومات المنشأة.',
  'xbrl.entity.saveFailed': 'فشل حفظ معلومات المنشأة.',
  'xbrl.entity.loadFailed': 'فشل تحميل معلومات المنشأة المحفوظة.',
  'xbrl.summary.totalRevenue': 'إجمالي الإيرادات',
  'xbrl.summary.totalExpenses': 'إجمالي المصروفات',
  'xbrl.summary.grossProfit': 'إجمالي الربح',
  'xbrl.summary.invoiceCount': 'إجمالي الفواتير',
  'xbrl.summary.netprofit': 'صافي الربح',
  'xbrl.summary.totalassets': 'إجمالي الأصول',
  'xbrl.readiness.label': 'درجة الجاهزية',
  'xbrl.readiness.entityIncomplete':
    'معلومات الكيان غير مكتملة — يرجى استكمال جميع الحقول المطلوبة',
  'xbrl.readiness.pending':
    'أكمل جميع الحقول المطلوبة عبر القوائم الخمس لإنشاء ملف XBRL',
  'xbrl.map.heading': 'تعيين تصنيف IFRS',
  'xbrl.map.subtitle':
    'بيانات فواتيرك مُعيَّنة إلى وسوم IFRS XBRL للتقديم عبر قيد',
  'xbrl.map.col.item': 'البند المالي',
  'xbrl.map.col.source': 'المصدر في InvoiceIQ',
  'xbrl.map.col.tag': 'وسم XBRL',
  'xbrl.map.col.value': 'القيمة (د.ك)',
  'xbrl.map.revenue': 'الإيرادات',
  'xbrl.map.costOfSales': 'تكلفة المبيعات',
  'xbrl.map.grossProfit': 'إجمالي الربح',
  'xbrl.map.professional': 'الخدمات المهنية',
  'xbrl.map.construction': 'الإنشاءات',
  'xbrl.map.wholesale': 'تجارة الجملة',
  'xbrl.map.food': 'الأغذية والمشروبات',
  'xbrl.map.logistics': 'الخدمات اللوجستية',
  'xbrl.map.other': 'أخرى',
  'xbrl.map.source.credit': 'إجمالي الفواتير الدائنة',
  'xbrl.map.source.debit': 'إجمالي الفواتير المدينة',
  'xbrl.map.source.net': 'الصافي (دائن ناقص مدين)',
  'xbrl.map.source.professional': 'الفئة: الخدمات المهنية',
  'xbrl.map.source.construction': 'الفئة: الإنشاءات',
  'xbrl.map.source.wholesale': 'الفئة: تجارة الجملة',
  'xbrl.map.source.food': 'الفئة: الأغذية والمشروبات',
  'xbrl.map.source.logistics': 'الفئة: الخدمات اللوجستية',
  'xbrl.map.source.other': 'جميع الفئات المتبقية',
  'xbrl.ready.heading': 'فحص جاهزية XBRL',
  'xbrl.check.entityName': 'اسم المنشأة المُبلِّغة موجود',
  'xbrl.check.crNumber': 'رقم السجل التجاري مُدخل',
  'xbrl.check.fiscalStart': 'تم تحديد تاريخ بداية السنة المالية',
  'xbrl.check.fiscalEnd': 'تم تحديد تاريخ نهاية السنة المالية',
  'xbrl.check.standard': 'تم تأكيد المعيار المحاسبي (IFRS)',
  'xbrl.check.revenue': 'بيانات الإيرادات متاحة',
  'xbrl.check.expenses': 'بيانات المصروفات متاحة',
  'xbrl.check.currency': 'تم تأكيد العملة (د.ك)',
  'xbrl.check.auditorName': 'اسم المدقق مُدخل',
  'xbrl.check.auditFirm': 'اسم شركة التدقيق مُدخل',
  'xbrl.ready.scoreLabel': 'من 10',
  'xbrl.ready.notReady': 'أكمل الحقول المطلوبة قبل التصدير',
  'xbrl.ready.almostReady': 'جاهز تقريباً — أكمل الحقول الناقصة',
  'xbrl.ready.almost': 'جاهز تقريباً — أكمل الحقول الناقصة',
  'xbrl.ready.ready': 'جاهز للتصدير',
  'xbrl.btn.generate': 'إنشاء ملف XBRL',
  'xbrl.btn.generateTooltip': 'أكمل الحقول المطلوبة لتمكين التصدير',
  'xbrl.btn.sample': 'تحميل ملف عينة',
  'xbrl.btn.portal': 'عرض بوابة قيد',
  'xbrl.how.heading': 'كيفية التقديم إلى بوابة قيد',
  'xbrl.how.step1':
    'انقر على "إنشاء ملف XBRL" أعلاه لتنزيل المستند الخاص بك.',
  'xbrl.how.step2':
    'سجّل الدخول إلى بوابة قيد عبر qayd.moci.gov.kw باستخدام هويتك المتنقلة الكويتية.',
  'xbrl.how.step3':
    'انتقل إلى قسم تقديم البيانات المالية وارفع ملف XBRL الذي تم إنشاؤه.',
  'xbrl.how.step4':
    'راجع نتائج التحقق من البوابة ثم أرسل الطلب للمراجعة التنظيمية.',
  'xbrl.how.note':
    'تُحدَّد مدد المراجعة من قِبل وزارة التجارة والصناعة. احتفظ بنسخة من الملف الذي تم إنشاؤه في سجلاتك.',
  'xbrl.taxonomyFootnote':
    'تتبع الوسوم تصنيف IFRS 2024 المعتمد لدى وزارة التجارة والصناعة الكويتية.',
  'xbrl.qaydReady': 'جاهز لقيد',
  'xbrl.qaydPending': 'قيد قيد الإعداد',
  'xbrl.tabs.ariaLabel': 'أقسام ملف العميل',
  'xbrl.toast.completeRequired': 'أكمل جميع الحقول المطلوبة قبل الإنشاء.',
  'xbrl.toast.generated': 'تم إنشاء ملف XBRL وتسجيله في سجل التقديمات.',
  'xbrl.toast.generateFailed': 'تعذر إنشاء تقديم XBRL. يرجى المحاولة مرة أخرى.',
  'xbrl.toast.validationErrors':
    'وجد التحقق أخطاء. يرجى إصلاحها قبل التنزيل.',
  'xbrl.toast.validationWarnings':
    'اجتاز التحقق مع تحذيرات. راجعها قبل التنزيل.',
  'xbrl.toast.validationPassed': 'اجتاز التحقق. ملف XBRL جاهز للتنزيل.',
  'xbrl.toast.sampleDownloaded': 'تم تنزيل ملف XBRL النموذجي.',
  'xbrl.history.heading': 'سجل التقديمات',
  'xbrl.history.subtitle':
    'يتم تسجيل كل ملف XBRL يتم إنشاؤه هنا للاحتفاظ بسجلاتك.',
  'xbrl.history.empty': 'لم يتم إنشاء أي ملفات XBRL لهذا العميل حتى الآن.',
  'xbrl.history.col.filename': 'اسم الملف',
  'xbrl.history.col.period': 'الفترة المالية',
  'xbrl.history.col.score': 'الجاهزية',
  'xbrl.history.col.generated': 'تاريخ الإنشاء',
  'xbrl.history.col.actions': 'الإجراءات',
  'xbrl.history.col.download': 'تنزيل',
  'xbrl.history.col.delete': 'حذف',
  'xbrl.history.deleteConfirm': 'هل تريد حذف سجل التقديم هذا؟',
  'xbrl.history.deleted': 'تم حذف التقديم.',
  'xbrl.history.deleteFailed': 'تعذر حذف التقديم.',
  'xbrl.history.downloadFailed': 'تعذر تنزيل هذا التقديم.',
  'xbrl.history.loadFailed': 'تعذر تحميل سجل التقديمات.',
  'xbrl.history.periodMissing': '—',

  // Financial Statements Summary (Generate XBRL tab)
  'xbrl.fsSummary.heading': 'ملخص القوائم المالية',
  'xbrl.fsSummary.subtitle':
    'ملخص للقراءة فقط للإجماليات المسجلة في علامات تبويب IFRS الخمس أعلاه.',
  'xbrl.fsSummary.income.title': 'قائمة الدخل',
  'xbrl.fsSummary.income.totalRevenue': 'إجمالي الإيرادات',
  'xbrl.fsSummary.income.totalExpenses': 'إجمالي المصروفات',
  'xbrl.fsSummary.income.profitForPeriod': 'ربح الفترة',
  'xbrl.fsSummary.income.totalComprehensive': 'إجمالي الدخل الشامل',
  'xbrl.fsSummary.balance.title': 'قائمة المركز المالي',
  'xbrl.fsSummary.balance.totalAssets': 'إجمالي الأصول',
  'xbrl.fsSummary.balance.totalLiabilities': 'إجمالي الالتزامات',
  'xbrl.fsSummary.balance.totalEquity': 'إجمالي حقوق الملكية',
  'xbrl.fsSummary.balance.balanced':
    'فحص التوازن: إجمالي الأصول = إجمالي حقوق الملكية والالتزامات.',
  'xbrl.fsSummary.balance.notBalanced':
    'فحص التوازن: قائمة المركز المالي غير متوازنة.',
  'xbrl.fsSummary.cash.title': 'قائمة التدفقات النقدية',
  'xbrl.fsSummary.cash.operating': 'صافي التدفقات من الأنشطة التشغيلية',
  'xbrl.fsSummary.cash.investing': 'صافي التدفقات من الأنشطة الاستثمارية',
  'xbrl.fsSummary.cash.financing': 'صافي التدفقات من الأنشطة التمويلية',
  'xbrl.fsSummary.cash.netChange': 'صافي التغير في النقدية',
  'xbrl.fsSummary.equity.title': 'قائمة التغيرات في حقوق الملكية',
  'xbrl.fsSummary.equity.closing': 'إجمالي حقوق الملكية الختامية',
  'xbrl.fsSummary.notes.title': 'الإيضاحات',
  'xbrl.fsSummary.notes.basis': 'أساس الإعداد',
  'xbrl.fsSummary.notes.empty': 'لم يتم تسجيله بعد.',

  // Financial Statements module — Arabic
  'fs.loading': 'جارٍ تحميل القوائم المالية…',
  'fs.tab.income': 'قائمة الدخل',
  'fs.tab.balance': 'الميزانية العمومية',
  'fs.tab.cashflows': 'التدفقات النقدية',
  'fs.tab.equity': 'حقوق الملكية',
  'fs.tab.notes': 'الإيضاحات',
  'fs.tab.generate': 'إنشاء XBRL',
  'fs.income.title': 'قائمة الأرباح أو الخسائر والدخل الشامل الآخر',
  'fs.income.subtitle': 'للسنة المنتهية في {date}',
  'fs.balance.title': 'قائمة المركز المالي',
  'fs.balance.subtitle': 'كما في {date}',
  'fs.cash.title': 'قائمة التدفقات النقدية',
  'fs.equity.title': 'قائمة التغيرات في حقوق الملكية',
  'fs.notes.title': 'الإيضاحات المتممة للقوائم المالية',
  'fs.generate.title': 'إنشاء ملف XBRL',
  'fs.generate.subtitle':
    'راجع الجاهزية، أكمل معلومات المنشأة، ثم أنشئ ملف XBRL الموسوم وفق IFRS.',
  'fs.section.revenue': 'الإيرادات',
  'fs.section.expenses': 'المصروفات',
  'fs.section.oci': 'الدخل الشامل الآخر',
  'fs.section.ncAssets': 'الأصول غير المتداولة',
  'fs.section.cAssets': 'الأصول المتداولة',
  'fs.section.ncLiab': 'الالتزامات غير المتداولة',
  'fs.section.cLiab': 'الالتزامات المتداولة',
  'fs.section.equity': 'حقوق الملكية',
  'fs.section.operating': 'الأنشطة التشغيلية',
  'fs.section.investing': 'الأنشطة الاستثمارية',
  'fs.section.financing': 'الأنشطة التمويلية',
  'fs.section.recon': 'التسوية',
  'fs.row.grossProfit': 'مجمل الربح',
  'fs.row.profitBeforeTax': 'الربح قبل الضريبة',
  'fs.row.profitForPeriod': 'ربح الفترة',
  'fs.row.totalOci': 'إجمالي الدخل الشامل الآخر',
  'fs.row.totalCompIncome': 'إجمالي الدخل الشامل',
  'fs.row.totalNcAssets': 'إجمالي الأصول غير المتداولة',
  'fs.row.totalCAssets': 'إجمالي الأصول المتداولة',
  'fs.row.totalAssets': 'إجمالي الأصول',
  'fs.row.totalNcLiab': 'إجمالي الالتزامات غير المتداولة',
  'fs.row.totalCLiab': 'إجمالي الالتزامات المتداولة',
  'fs.row.totalLiab': 'إجمالي الالتزامات',
  'fs.row.totalEquity': 'إجمالي حقوق الملكية',
  'fs.row.totalEquityLiab': 'إجمالي حقوق الملكية والالتزامات',
  'fs.row.netOperating': 'صافي النقد من الأنشطة التشغيلية',
  'fs.row.netInvesting': 'صافي النقد من الأنشطة الاستثمارية',
  'fs.row.netFinancing': 'صافي النقد من الأنشطة التمويلية',
  'fs.row.netCashChange': 'صافي الزيادة/النقص في النقدية',
  'fs.row.cashAtEnd': 'النقدية في نهاية الفترة',
  'fs.save.income': 'حفظ قائمة الدخل',
  'fs.save.balance': 'حفظ قائمة المركز المالي',
  'fs.save.cash': 'حفظ التدفقات النقدية',
  'fs.save.equity': 'حفظ حقوق الملكية',
  'fs.save.notes': 'حفظ الإيضاحات',
  'fs.balance.matches': 'إجمالي الأصول = إجمالي حقوق الملكية والالتزامات.',
  'fs.balance.mismatch': 'قائمة المركز المالي غير متوازنة.',
  'fs.equity.col.movement': 'الحركة',
  'fs.equity.col.shareCapital': 'رأس المال',
  'fs.equity.col.retainedEarnings': 'الأرباح المحتجزة',
  'fs.equity.col.otherReserves': 'احتياطيات أخرى',
  'fs.equity.col.totalEquity': 'إجمالي حقوق الملكية',
  'fs.equity.row.opening': 'الرصيد الافتتاحي',
  'fs.equity.row.tci': 'إجمالي الدخل الشامل',
  'fs.equity.row.tciHint': 'مُرحَّل تلقائياً من قائمة الدخل',
  'fs.equity.row.dividends': 'توزيعات الأرباح المدفوعة',
  'fs.equity.row.issuances': 'إصدارات الأسهم',
  'fs.equity.row.closing': 'الرصيد الختامي',
  'fs.notes.basis': 'أساس الإعداد',
  'fs.notes.goingConcern': 'بيان الاستمرارية',
  'fs.notes.ifrs': 'بيان الالتزام بـ IFRS',
  'fs.notes.policies': 'السياسات المحاسبية الهامة',
  'fs.notes.related': 'معاملات الأطراف ذات العلاقة',
  'fs.notes.contingent': 'الالتزامات الطارئة',
  'fs.notes.events': 'الأحداث اللاحقة لفترة التقرير',
  'fs.readiness.heading': 'ملخص الجاهزية',
  'fs.readiness.subtitle': 'مدى اكتمال القوائم المالية الخمس وفق IFRS',
  'fs.readiness.qaydReady': 'جاهز لقيد',
  'fs.readiness.qaydPending': 'قيد الإعداد لقيد',
  'fs.readiness.fieldsComplete': '{filled}/{total} حقل مكتمل',
  'fs.toast.loadFailed': 'فشل تحميل القوائم المالية المحفوظة',
  'fs.toast.saved': 'تم حفظ {label}',
  'fs.toast.saveFailed': 'فشل حفظ {label}',
  'fs.label.incomeStatement': 'قائمة الدخل',
  'fs.label.balanceSheet': 'قائمة المركز المالي',
  'fs.label.cashFlows': 'التدفقات النقدية',
  'fs.label.equity': 'قائمة التغيرات في حقوق الملكية',
  'fs.label.notes': 'الإيضاحات',
  'fs.li.revenue': 'الإيرادات',
  'fs.li.otherIncome': 'إيرادات أخرى',
  'fs.li.costOfSales': 'تكلفة المبيعات',
  'fs.li.distributionCosts': 'تكاليف التوزيع',
  'fs.li.administrativeExpenses': 'مصروفات إدارية',
  'fs.li.otherExpenses': 'مصروفات أخرى',
  'fs.li.financeIncome': 'إيرادات تمويل',
  'fs.li.financeCosts': 'تكاليف تمويل',
  'fs.li.shareOfProfit': 'حصة في أرباح الشركات الزميلة',
  'fs.li.incomeTax': 'مصروف ضريبة الدخل',
  'fs.li.revaluationSurplus': 'فائض إعادة التقييم',
  'fs.li.remeasurement': 'إعادة قياس خطط المنافع المحددة',
  'fs.li.ppe': 'الممتلكات والمصانع والمعدات',
  'fs.li.investmentProperty': 'العقارات الاستثمارية',
  'fs.li.intangibles': 'الأصول غير الملموسة',
  'fs.li.goodwill': 'الشهرة',
  'fs.li.investmentsAssociates': 'الاستثمارات في الشركات الزميلة',
  'fs.li.otherFinancialNc': 'أصول مالية أخرى — غير متداولة',
  'fs.li.deferredTaxAssets': 'أصول ضريبية مؤجلة',
  'fs.li.inventories': 'المخزون',
  'fs.li.tradeReceivables': 'الذمم المدينة التجارية وأخرى',
  'fs.li.cash': 'النقدية وما في حكمها',
  'fs.li.otherCurrentAssets': 'أصول متداولة أخرى',
  'fs.li.financialLiabNc': 'التزامات مالية — غير متداولة',
  'fs.li.deferredTaxLiab': 'التزامات ضريبية مؤجلة',
  'fs.li.provisionsNc': 'مخصصات — غير متداولة',
  'fs.li.tradePayables': 'الذمم الدائنة التجارية وأخرى',
  'fs.li.financialLiabC': 'التزامات مالية — متداولة',
  'fs.li.currentTaxLiab': 'التزامات ضريبية متداولة',
  'fs.li.provisionsC': 'مخصصات — متداولة',
  'fs.li.issuedCapital': 'رأس المال المُصدَر',
  'fs.li.retainedEarnings': 'الأرباح المحتجزة',
  'fs.li.otherReserves': 'احتياطيات أخرى',
  'fs.li.cashFromCustomers': 'مقبوضات نقدية من العملاء',
  'fs.li.cashToSuppliers': 'مدفوعات نقدية للموردين والموظفين',
  'fs.li.taxesPaid': 'ضرائب الدخل المدفوعة',
  'fs.li.otherOperating': 'تدفقات نقدية تشغيلية أخرى',
  'fs.li.purchasePpe': 'شراء ممتلكات ومصانع ومعدات',
  'fs.li.proceedsDisposal': 'متحصلات من بيع الأصول',
  'fs.li.purchaseInvestments': 'شراء استثمارات',
  'fs.li.proceedsInvestments': 'متحصلات من الاستثمارات',
  'fs.li.proceedsBorrowings': 'متحصلات من القروض',
  'fs.li.repaymentBorrowings': 'سداد القروض',
  'fs.li.dividendsPaid': 'توزيعات أرباح مدفوعة',
  'fs.li.cashBeginning': 'النقدية في بداية الفترة',
  'fsExtract.conflictTitle':
    'القيمة المستخرجة تختلف عن بيانات الفاتورة — أيهما يجب استخدامه؟',
  'fsExtract.invoice': 'الفاتورة',
  'fsExtract.extracted': 'المستخرجة',
  'fsExtract.keepInvoice': 'الإبقاء على بيانات الفاتورة',
  'fsExtract.useExtracted': 'استخدام القيمة المستخرجة',
  'fs.aria.tabs': 'أقسام القوائم المالية',

  // XBRL Validation Report — Arabic
  'xbrlVal.title': 'تقرير التحقق من XBRL',
  'xbrlVal.subtitle': 'التحقق قبل التصدير عبر 4 طبقات',
  'xbrlVal.score': 'درجة التحقق',
  'xbrlVal.layer.structural': 'التحقق الهيكلي',
  'xbrlVal.layer.business': 'قواعد الأعمال',
  'xbrlVal.layer.qayd': 'قواعد منصة قيد',
  'xbrlVal.layer.taxonomy': 'تصنيف IFRS',
  'xbrlVal.passed': 'ناجح',
  'xbrlVal.failed': 'فشل',
  'xbrlVal.warning': 'تحذير',
  'xbrlVal.errorsFound': '{count} أخطاء',
  'xbrlVal.warningsFound': '{count} تحذيرات',
  'xbrlVal.cta.fix': 'إصلاح {count} أخطاء',
  'xbrlVal.cta.review': 'مراجعة التحذيرات والتنزيل',
  'xbrlVal.cta.download': 'تنزيل ملف XBRL',
  'xbrlVal.goToField': 'الانتقال إلى الحقل',
  'xbrlVal.summary.allPassed': 'اجتازت جميع فحوصات التحقق.',
  'xbrlVal.summary.someFailed':
    'تم اكتشاف {errors} خطأ و {warnings} تحذير.',
  'xbrlVal.close': 'إغلاق',
};

const DICTS: Record<Lang, Dict> = { en: EN, ar: AR };

/**
 * Apply <html dir=...> / font class side-effects for the current language.
 * Kept outside the component so it can also run on initial load before React
 * mounts, preventing a flash of LTR content when Arabic is persisted.
 */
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
  } catch {
    // ignore localStorage access errors (private mode, etc.)
  }
  return 'en';
}

/**
 * Provider for the i18n context. Wrap at the root of the app so every page
 * can call `useI18n()`.
 */
export function I18nProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => readInitialLang());

  // Keep <html dir/lang/class> in sync with the current language.
  useEffect(() => {
    applyLangToDocument(lang);
  }, [lang]);

  const setLang = useCallback((next: Lang) => {
    setLangState(next);
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore localStorage write errors
    }
  }, []);

  const t = useCallback(
    (key: string, fallback?: string) => {
      const dict = DICTS[lang];
      if (dict && Object.prototype.hasOwnProperty.call(dict, key)) {
        return dict[key];
      }
      // Always fall back to the English dictionary, then to an explicit
      // fallback, then to the key itself so missing keys are obvious.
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

/** Hook to consume the i18n context. Throws if used outside the provider. */
export function useI18n(): I18nContextValue {
  const ctx = useContext(I18nContext);
  if (!ctx) {
    throw new Error('useI18n must be used inside <I18nProvider>');
  }
  return ctx;
}

/**
 * Eagerly apply the persisted language to <html> before React renders. This
 * is safe to call from module top-level because it only touches the DOM and
 * localStorage. It prevents an LTR flash on reload when Arabic is active.
 */
if (typeof document !== 'undefined') {
  applyLangToDocument(readInitialLang());
}