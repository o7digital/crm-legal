'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { AppShell } from '../../components/AppShell';
import { Guard } from '../../components/Guard';
import { useApi, useAuth } from '../../contexts/AuthContext';

const tiles = [
  { href: '/admin/users', title: 'Users & roles', description: 'Gerer avocats, assistants et permissions du cabinet.' },
  { href: '/admin/parameters', title: 'Firm settings', description: 'Parametrage CRM, clients, prestations et donnees structure.' },
  { href: '/admin/calendar', title: 'Calendar integration', description: 'Connecter Google Calendar pour les deadlines et audiences.' },
  { href: '/admin/ocr-scan', title: 'Document scan', description: 'Scanner des documents, factures et pieces pour la demo.' },
  { href: '/admin/subscriptions', title: 'Workspace billing', description: 'Gestion multi-tenant et fondations abonnement.' },
  { href: '/admin/mail', title: 'Email integration', description: 'Connecter la messagerie du cabinet pour relances et envois.' },
  { href: '/admin/benchmarking', title: 'Jurisdictions & campaigns', description: 'Configurer campagnes, audiences et contenus du workspace.' },
  { href: '/admin/reporting', title: 'Reporting', description: 'KPIs cabinet, performance equipe et suivi business.' },
  { href: '/admin/goals', title: 'Matter targets', description: 'Objectifs de dossiers, revenus et capacite equipe.' },
  { href: '/admin/contracts', title: 'Legal documents', description: 'Modeles juridiques, variables et supports de signature.' },
] as const;

type AdminContextResponse = {
  isCustomerWorkspace?: boolean;
};

export default function AdminHomePage() {
  const { token } = useAuth();
  const api = useApi(token);
  const [hideSubscriptionsTile, setHideSubscriptionsTile] = useState(false);

  useEffect(() => {
    if (!token) return;
    let active = true;

    api<AdminContextResponse>('/admin/context', { method: 'GET' })
      .then((data) => {
        if (!active) return;
        setHideSubscriptionsTile(Boolean(data?.isCustomerWorkspace));
      })
      .catch(() => {
        if (!active) return;
        setHideSubscriptionsTile(false);
      });

    return () => {
      active = false;
    };
  }, [api, token]);

  const visibleTiles = useMemo(
    () => (hideSubscriptionsTile ? tiles.filter((tile) => tile.href !== '/admin/subscriptions') : tiles),
    [hideSubscriptionsTile],
  );

  return (
    <Guard>
      <AppShell>
        <div className="mb-6">
          <p className="text-sm uppercase tracking-[0.15em] text-slate-400">Administration</p>
          <h1 className="text-3xl font-semibold">Cabinet & workspace</h1>
        </div>

        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {visibleTiles.map((tile) => (
            <Link key={tile.href} href={tile.href} className="card group p-5 hover:bg-white/5 transition">
              <p className="text-lg font-semibold">{tile.title}</p>
              <p className="mt-2 text-sm text-slate-400">{tile.description}</p>
              <p className="mt-4 text-xs text-slate-500 group-hover:text-slate-300">Open →</p>
            </Link>
          ))}
        </div>
      </AppShell>
    </Guard>
  );
}
