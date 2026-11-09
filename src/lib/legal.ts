// Public website pages served by the VELA server (privacy, terms, support, delete account).
const SITE = ((import.meta.env.VITE_SITE_URL as string | undefined) || (import.meta.env.VITE_API_BASE as string | undefined) || '').replace(/\/$/, '');

export const siteUrl = (path: string) => `${SITE}${path}`;
export const LEGAL = {
  privacy: siteUrl('/privacy'),
  terms: siteUrl('/terms'),
  support: siteUrl('/support'),
  deleteAccount: siteUrl('/delete-account'),
};
