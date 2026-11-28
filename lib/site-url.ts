/**
 * Central canonical URL configuration for REIS Event Services.
 *
 * Set NEXT_PUBLIC_SITE_URL to https://www.thereiseventsuk.online
 * in the Vercel production environment.
 */
export function getSiteUrl(): string {
  const configuredUrl = process.env.NEXT_PUBLIC_SITE_URL?.trim();

  if (configuredUrl) {
    return configuredUrl.replace(/\/+$/, "");
  }

  if (process.env.NODE_ENV !== "production") {
    return "http://localhost:3000";
  }

  return "https://www.thereiseventsuk.online";
}
