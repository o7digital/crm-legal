'use client';

import { useMemo, useState } from 'react';
import { AppShell } from '../../../components/AppShell';
import { Guard } from '../../../components/Guard';
import { useI18n } from '../../../contexts/I18nContext';
import type { LanguageCode } from '../../../i18n/types';

type TemplateCard = {
  title: string;
  description: string;
  href: string;
};

type ContractsUi = {
  heading: string;
  intro: string;
  hint: string;
  openLabel: string;
  downloadLabel: string;
  pdfLabel: string;
  variablesTitle: string;
  legalNote: string;
  printError: string;
  templates: TemplateCard[];
};

const UI_BY_LANGUAGE_CORE: Record<'fr' | 'en' | 'es', ContractsUi> = {
  fr: {
    heading: 'Documents juridiques',
    intro: 'Bibliotheque de modeles juridiques prets pour la demo o7 Pulse Legal.',
    hint: "Astuce: completez les variables {{...}} puis exportez en PDF.",
    openLabel: 'Ouvrir',
    downloadLabel: 'Telecharger',
    pdfLabel: 'Generate PDF',
    variablesTitle: 'Variables principales a renseigner',
    legalNote: 'Note: ces modeles de demonstration doivent etre valides par un avocat avant usage reel.',
    printError: 'Impossible d ouvrir la fenetre PDF. Autorisez les popups puis reessayez.',
    templates: [
      {
        title: '01 - Convention d honoraires',
        description: 'Mandat principal client, honoraires, scope et modalites de facturation.',
        href: '/contracts/fr/01_master_service_agreement_template.md',
      },
      {
        title: '02 - Lettre de mission',
        description: 'Cadrage du dossier, objectifs, perimetre et points de vigilance.',
        href: '/contracts/fr/02_dpa_rgpd_template.md',
      },
      {
        title: '03 - Procuration / pouvoir',
        description: 'Autorisation de representation, depot et signature procedurale.',
        href: '/contracts/fr/03_annexe_securite_template.md',
      },
      {
        title: '04 - Mise en demeure / memo',
        description: 'Support de precontentieux, formal notice et synthese juridique.',
        href: '/contracts/fr/04_annexe_sous_traitants_template.md',
      },
    ],
  },
  en: {
    heading: 'Legal documents',
    intro: 'Reusable legal-document pack for the o7 Pulse Legal demo.',
    hint: 'Tip: fill {{...}} placeholders, then export to PDF.',
    openLabel: 'Open',
    downloadLabel: 'Download',
    pdfLabel: 'Generate PDF',
    variablesTitle: 'Main variables to fill',
    legalNote: 'Legal note: demo templates must be validated by counsel before real-life use.',
    printError: 'Unable to open PDF window. Enable popups and retry.',
    templates: [
      {
        title: '01 - Fee agreement',
        description: 'Core engagement terms, fees, billing and scope of services.',
        href: '/contracts/en/01_master_service_agreement_template.md',
      },
      {
        title: '02 - Engagement letter',
        description: 'Matter scope, objectives and legal work assumptions.',
        href: '/contracts/en/02_dpa_rgpd_template.md',
      },
      {
        title: '03 - Power of attorney',
        description: 'Authority to file, represent and sign on behalf of the client.',
        href: '/contracts/en/03_annexe_securite_template.md',
      },
      {
        title: '04 - Formal notice / legal memo',
        description: 'Pre-litigation notice and structured legal analysis support.',
        href: '/contracts/en/04_annexe_sous_traitants_template.md',
      },
    ],
  },
  es: {
    heading: 'Documentos legales',
    intro: 'Biblioteca de plantillas legales para la demo o7 Pulse Legal.',
    hint: 'Tip: completa las variables {{...}} y luego exporta a PDF.',
    openLabel: 'Abrir',
    downloadLabel: 'Descargar',
    pdfLabel: 'Generate PDF',
    variablesTitle: 'Variables principales a completar',
    legalNote: 'Nota legal: estas plantillas demo deben ser validadas por asesoria juridica antes de uso real.',
    printError: 'No se pudo abrir la ventana PDF. Habilita popups y vuelve a intentar.',
    templates: [
      {
        title: '01 - Hoja de honorarios',
        description: 'Mandato principal, honorarios, alcance y facturacion.',
        href: '/contracts/es/01_master_service_agreement_template.md',
      },
      {
        title: '02 - Carta de encargo',
        description: 'Alcance del asunto, objetivos y perimetro juridico.',
        href: '/contracts/es/02_dpa_rgpd_template.md',
      },
      {
        title: '03 - Poder de representacion',
        description: 'Autorizacion para representar, presentar y firmar.',
        href: '/contracts/es/03_annexe_securite_template.md',
      },
      {
        title: '04 - Requerimiento / memo',
        description: 'Precontentioso, requerimiento formal y memo juridico.',
        href: '/contracts/es/04_annexe_sous_traitants_template.md',
      },
    ],
  },
};

const UI_BY_LANGUAGE: Record<LanguageCode, ContractsUi> = {
  ...UI_BY_LANGUAGE_CORE,
  it: UI_BY_LANGUAGE_CORE.en,
  de: UI_BY_LANGUAGE_CORE.en,
  pt: UI_BY_LANGUAGE_CORE.en,
  nl: UI_BY_LANGUAGE_CORE.en,
  ru: UI_BY_LANGUAGE_CORE.en,
  no: UI_BY_LANGUAGE_CORE.en,
  ja: UI_BY_LANGUAGE_CORE.en,
  zh: UI_BY_LANGUAGE_CORE.en,
  ar: UI_BY_LANGUAGE_CORE.en,
};

function escapeHtml(raw: string): string {
  return raw
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

export default function AdminContractsPage() {
  const { language } = useI18n();
  const [pdfBusyHref, setPdfBusyHref] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);

  const ui = useMemo(() => UI_BY_LANGUAGE[language] || UI_BY_LANGUAGE.en, [language]);

  const generatePdf = async (template: TemplateCard) => {
    setPdfError(null);
    setPdfBusyHref(template.href);
    try {
      const res = await fetch(template.href, { cache: 'no-store' });
      if (!res.ok) throw new Error(`Unable to load template (${res.status})`);
      const text = await res.text();

      const popup = window.open('', '_blank', 'noopener,noreferrer');
      if (!popup) {
        setPdfError(ui.printError);
        return;
      }

      popup.document.open();
      popup.document.write(`<!doctype html>
<html>
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(template.title)}</title>
  <style>
    body { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, "Liberation Mono", "Courier New", monospace; margin: 24px; color: #111827; }
    h1 { font-size: 20px; margin-bottom: 12px; }
    pre { white-space: pre-wrap; font-size: 12px; line-height: 1.45; }
    @media print { body { margin: 12mm; } }
  </style>
</head>
<body>
  <h1>${escapeHtml(template.title)}</h1>
  <pre>${escapeHtml(text)}</pre>
</body>
</html>`);
      popup.document.close();
      popup.focus();
      setTimeout(() => {
        popup.print();
      }, 250);
    } catch (err) {
      setPdfError(err instanceof Error ? err.message : 'PDF generation failed');
    } finally {
      setPdfBusyHref(null);
    }
  };

  return (
    <Guard>
      <AppShell>
        <div className="mb-6">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Admin</p>
          <h1 className="text-3xl font-semibold">{ui.heading}</h1>
        </div>

        <div className="card p-6 text-slate-300">
          <p className="text-sm text-slate-300">{ui.intro}</p>
          <p className="mt-2 text-xs text-slate-400">
            {ui.hint.split('{{...}}')[0]}
            <span className="font-mono">{'{{...}}'}</span>
            {ui.hint.split('{{...}}')[1] || ''}
          </p>
        </div>

        <div className="mt-6 grid gap-4 md:grid-cols-2">
          {ui.templates.map((tpl) => (
            <div key={tpl.href} className="card p-5">
              <p className="text-lg font-semibold text-slate-100">{tpl.title}</p>
              <p className="mt-2 text-sm text-slate-400">{tpl.description}</p>
              <div className="mt-4 flex flex-wrap gap-2">
                <a className="btn-secondary text-sm" href={tpl.href} target="_blank" rel="noreferrer">
                  {ui.openLabel}
                </a>
                <a className="btn-primary text-sm" href={tpl.href} download>
                  {ui.downloadLabel}
                </a>
                <button
                  type="button"
                  className="btn-secondary text-sm"
                  onClick={() => void generatePdf(tpl)}
                  disabled={pdfBusyHref === tpl.href}
                >
                  {pdfBusyHref === tpl.href ? 'Generating...' : ui.pdfLabel}
                </button>
              </div>
            </div>
          ))}
        </div>

        <div className="card mt-6 p-5">
          <p className="text-sm font-semibold text-slate-100">{ui.variablesTitle}</p>
          <div className="mt-3 grid gap-2 text-xs text-slate-300 md:grid-cols-2">
            <p className="font-mono">{'{{client_name}}'}</p>
            <p className="font-mono">{'{{client_address}}'}</p>
            <p className="font-mono">{'{{matter_reference}}'}</p>
            <p className="font-mono">{'{{lawyer_name}}'}</p>
            <p className="font-mono">{'{{bar_number}}'}</p>
            <p className="font-mono">{'{{fee_amount}}'}</p>
            <p className="font-mono">{'{{court_name}}'}</p>
            <p className="font-mono">{'{{hearing_date}}'}</p>
          </div>
          <p className="mt-4 text-xs text-slate-500">{ui.legalNote}</p>
          {pdfError ? <p className="mt-3 text-xs text-amber-300">{pdfError}</p> : null}
        </div>
      </AppShell>
    </Guard>
  );
}
