export const LEGAL_CONTACT_TYPES = [
  'Client',
  'Prospect',
  'Partie adverse',
  'Avocat',
  'Expert',
  'Juridiction',
  'Notaire',
  'Huissier',
] as const;

export const LEGAL_PRACTICE_AREAS = [
  'Contentieux commercial',
  'Droit des societes',
  'Droit international des affaires',
  'Conformite',
  'Droit social',
  'Immobilier',
  'Recouvrement',
  'Revue contractuelle',
] as const;

export const LEGAL_LAWYERS = [
  'Me Claire Beaumont',
  'Me Antoine Lefevre',
  'Me Sarah Keller',
] as const;

export const LEGAL_DEADLINE_TYPES = [
  'Audience',
  'Depot',
  'Signature',
  'Relance client',
  'Rappel paiement',
  'Reunion interne',
  'Redaction',
  'Revue documentaire',
] as const;

export const LEGAL_PRIORITY_OPTIONS = ['Basse', 'Moyenne', 'Haute', 'Urgente'] as const;

export const LEGAL_RISK_LEVELS = ['Faible', 'Moyen', 'Eleve', 'Critique'] as const;

export const LEGAL_AI_STATUS_OPTIONS = [
  'A analyser',
  'Revue IA en cours',
  'Synthese prete',
  'Pieces manquantes detectees',
  'Alerte urgence',
] as const;

type TranslateFn = (key: string, params?: Record<string, string | number>) => string;

const CONTACT_TYPE_KEYS: Record<(typeof LEGAL_CONTACT_TYPES)[number], string> = {
  Client: 'legal.value.contactType.client',
  Prospect: 'legal.value.contactType.prospect',
  'Partie adverse': 'legal.value.contactType.opposingParty',
  Avocat: 'legal.value.contactType.lawyer',
  Expert: 'legal.value.contactType.expert',
  Juridiction: 'legal.value.contactType.court',
  Notaire: 'legal.value.contactType.notary',
  Huissier: 'legal.value.contactType.bailiff',
};

const PRACTICE_AREA_KEYS: Record<(typeof LEGAL_PRACTICE_AREAS)[number], string> = {
  'Contentieux commercial': 'legal.value.practiceArea.commercialLitigation',
  'Droit des societes': 'legal.value.practiceArea.corporate',
  'Droit international des affaires': 'legal.value.practiceArea.internationalBusiness',
  Conformite: 'legal.value.practiceArea.compliance',
  'Droit social': 'legal.value.practiceArea.employment',
  Immobilier: 'legal.value.practiceArea.realEstate',
  Recouvrement: 'legal.value.practiceArea.debtRecovery',
  'Revue contractuelle': 'legal.value.practiceArea.contractReview',
};

const DEADLINE_TYPE_KEYS: Record<(typeof LEGAL_DEADLINE_TYPES)[number], string> = {
  Audience: 'legal.value.deadlineType.hearing',
  Depot: 'legal.value.deadlineType.filing',
  Signature: 'legal.value.deadlineType.signature',
  'Relance client': 'legal.value.deadlineType.clientFollowUp',
  'Rappel paiement': 'legal.value.deadlineType.paymentReminder',
  'Reunion interne': 'legal.value.deadlineType.internalMeeting',
  Redaction: 'legal.value.deadlineType.drafting',
  'Revue documentaire': 'legal.value.deadlineType.documentReview',
};

const PRIORITY_KEYS: Record<(typeof LEGAL_PRIORITY_OPTIONS)[number], string> = {
  Basse: 'legal.value.priority.low',
  Moyenne: 'legal.value.priority.medium',
  Haute: 'legal.value.priority.high',
  Urgente: 'legal.value.priority.urgent',
};

const RISK_LEVEL_KEYS: Record<(typeof LEGAL_RISK_LEVELS)[number], string> = {
  Faible: 'legal.value.risk.low',
  Moyen: 'legal.value.risk.medium',
  Eleve: 'legal.value.risk.high',
  Critique: 'legal.value.risk.critical',
};

const AI_STATUS_KEYS: Record<(typeof LEGAL_AI_STATUS_OPTIONS)[number], string> = {
  'A analyser': 'legal.value.aiStatus.toAnalyze',
  'Revue IA en cours': 'legal.value.aiStatus.inReview',
  'Synthese prete': 'legal.value.aiStatus.summaryReady',
  'Pieces manquantes detectees': 'legal.value.aiStatus.missingDocs',
  'Alerte urgence': 'legal.value.aiStatus.urgentAlert',
};

const INVOICE_STATUS_KEYS = {
  'A emettre': 'legal.value.invoiceStatus.toIssue',
  Envoyee: 'legal.value.invoiceStatus.sent',
  'En retard': 'legal.value.invoiceStatus.overdue',
  Payee: 'legal.value.invoiceStatus.paid',
} as const;

type InvoiceDemoStatus = keyof typeof INVOICE_STATUS_KEYS;

function translateMappedValue<T extends string>(
  t: TranslateFn,
  value: T | null | undefined,
  mapping: Partial<Record<T, string>>,
) {
  if (!value) return '';
  const key = mapping[value];
  return key ? t(key) : value;
}

export function getLegalContactTypeLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, CONTACT_TYPE_KEYS);
}

export function getLegalPracticeAreaLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, PRACTICE_AREA_KEYS);
}

export function getLegalDeadlineTypeLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, DEADLINE_TYPE_KEYS);
}

export function getLegalPriorityLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, PRIORITY_KEYS);
}

export function getLegalRiskLevelLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, RISK_LEVEL_KEYS);
}

export function getLegalAiStatusLabel(t: TranslateFn, value?: string | null) {
  return translateMappedValue(t, value, AI_STATUS_KEYS);
}

export function getLegalPipelineLabel(t: TranslateFn, value?: string | null) {
  if (!value) return '';
  if (value === 'Intake') return t('legal.pipeline.intake');
  if (value === 'Progression du dossier' || value === 'Matter Progression' || value === 'Post Sales') {
    return t('legal.pipeline.matterProgression');
  }
  return value;
}

export function getInvoiceDemoStatusKey(invoice: { dueDate?: string | null; extractedRaw?: unknown }): InvoiceDemoStatus {
  const raw = invoice.extractedRaw;
  if (raw && typeof raw === 'object' && typeof (raw as { demoStatus?: unknown }).demoStatus === 'string') {
    const status = (raw as { demoStatus: string }).demoStatus as InvoiceDemoStatus;
    return status in INVOICE_STATUS_KEYS ? status : 'Envoyee';
  }
  if (!invoice.dueDate) return 'A emettre';
  const dueDate = new Date(invoice.dueDate);
  if (Number.isNaN(dueDate.getTime())) return 'Envoyee';
  const now = new Date();
  return dueDate < now ? 'En retard' : 'Envoyee';
}

export function getInvoiceDemoStatus(invoice: { dueDate?: string | null; extractedRaw?: unknown }) {
  return getInvoiceDemoStatusKey(invoice);
}

export function getInvoiceDemoStatusLabel(t: TranslateFn, invoice: { dueDate?: string | null; extractedRaw?: unknown }) {
  const status = getInvoiceDemoStatusKey(invoice);
  return t(INVOICE_STATUS_KEYS[status]);
}

export function getPriorityTone(priority?: string | null) {
  const value = String(priority || '').toLowerCase();
  if (value.includes('urgent')) return 'border-rose-400/30 bg-rose-500/10 text-rose-100';
  if (value.includes('haute')) return 'border-amber-400/30 bg-amber-500/10 text-amber-100';
  if (value.includes('moy')) return 'border-cyan-400/30 bg-cyan-500/10 text-cyan-100';
  return 'border-white/10 bg-white/5 text-slate-200';
}

export function getRiskTone(risk?: string | null) {
  const value = String(risk || '').toLowerCase();
  if (value.includes('crit')) return 'bg-rose-500/15 text-rose-100';
  if (value.includes('ele')) return 'bg-amber-500/15 text-amber-100';
  if (value.includes('moy')) return 'bg-cyan-500/15 text-cyan-100';
  return 'bg-emerald-500/15 text-emerald-100';
}
