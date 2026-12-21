import { PDF_BRAND_LOGO_ASPECT, PDF_BRAND_LOGO_DATA_URL } from './pdfBrandLogoData';

/**
 * Render the actual Nandys Aura brand logo synchronously on the left side of a PDF header.
 * Uses a pre-composited, tight-cropped opaque JPEG Data URL (no async race, no CORS,
 * no PNG alpha/SMask viewer issues, and no text-based logo fallback).
 * Returns the bottom Y coordinate of the logo block so callers can align dividers cleanly.
 */
export const drawPdfLeftBrandLogo = (doc, { x, topY, height = 20 } = {}) => {
  const width = height * PDF_BRAND_LOGO_ASPECT;
  doc.addImage(PDF_BRAND_LOGO_DATA_URL, 'JPEG', x, topY, width, height, 'nandys-aura-logo', 'FAST');
  return topY + height;
};
