import { LEGAL_CONTACT_TYPES } from './legalDemo';

export const CLIENT_FUNCTION_OPTIONS = LEGAL_CONTACT_TYPES;

export function getClientDisplayName(client: {
  firstName?: string | null;
  name?: string | null;
}): string {
  const firstName = (client.firstName || '').trim();
  const lastName = (client.name || '').trim();
  const full = `${firstName} ${lastName}`.trim();
  return full || '—';
}
