// Placeholder for company logo in base64
// Replace LOGO_BASE64 with actual base64 encoded logo string if needed
export const LOGO_BASE64 = ''

export function ensureLogoIsBase64(logo?: string): string {
  if (logo && logo.length > 0) return logo
  return LOGO_BASE64
}
