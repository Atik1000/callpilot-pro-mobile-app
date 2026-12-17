export interface WhatsAppTemplate {
  key: string;
  label: string;
  body: string;
  usesMessage: boolean;
  fixedWording: boolean;
}

/** Use the same provider-approved mappings as the web message composer. */
export function approvedWhatsAppTemplates(settings: Record<string, unknown>): WhatsAppTemplate[] {
  const telnyx = settings.messaging_provider === 'telnyx';
  const mappings = settings.templates;
  if (!mappings || typeof mappings !== 'object' || Array.isArray(mappings)) return [];
  return Object.entries(mappings).flatMap(([key, value]) => {
    if (['kid', 'toe'].includes(key.toLowerCase()) || !value || typeof value !== 'object') return [];
    const mapping = value as Record<string, unknown>;
    if (mapping.approved !== true || (telnyx
      ? mapping.provider !== 'telnyx' || !(mapping.template_id || mapping.name)
      : mapping.provider === 'telnyx' || !mapping.content_sid)) return [];
    const usesMessage = telnyx && Array.isArray(mapping.parameters)
      && mapping.parameters.some(value => typeof value === 'string' && value.includes('{message}'));
    return [{ key, label: key.replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase()),
      body: typeof mapping.body === 'string' ? mapping.body : '', usesMessage,
      fixedWording: telnyx && !usesMessage }];
  });
}
