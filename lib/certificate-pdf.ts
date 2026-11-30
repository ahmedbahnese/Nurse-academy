import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { promises as fs } from "node:fs";
import path from "node:path";
import { ArabicShaper } from "arabic-persian-reshaper";

/**
 * Certificate PDF builder — Nurse Academy.
 *
 * Arabic names / course titles render with the embedded Amiri font
 * (SIL OFL, lib/fonts/Amiri-*.ttf) via @pdf-lib/fontkit. pdf-lib does no
 * Arabic shaping or bidi reordering on its own, so Arabic runs are first
 * converted to presentation forms (arabic-persian-reshaper) and reversed
 * to visual order — see toVisualArabic. Without that step the glyphs
 * would render disconnected and in logical order.
 *
 * If the Arabic fonts cannot be loaded/embedded at runtime, rendering
 * falls back to the previous Latin-only behaviour (Helvetica + ASCII
 * strip) and logs the failure, so the download still works degraded
 * instead of 500ing. Fonts ship with the server bundle from lib/fonts
 * (traced by Next's file tracer via the process.cwd() path below).
 */

export interface CertificatePdfData {
  certificateNumber: string;
  issuedAt: string;
  recipientName: string;
  courseTitleAr?: string | null;
  courseTitleEn?: string | null;
  verifyUrl: string;
}

const PAGE_WIDTH = 842;
const PAGE_HEIGHT = 595;

const COLOR_HEADING = rgb(0.32, 0.25, 0.65);
const COLOR_BODY = rgb(0.35, 0.34, 0.42);
const COLOR_DARK = rgb(0.18, 0.16, 0.25);
const COLOR_MUTED = rgb(0.42, 0.4, 0.48);

/** Arabic letters, Arabic-Indic digits, presentation forms. */
const ARABIC_RE = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-ﹿ]/;

export function hasArabic(text: string): boolean {
  return ARABIC_RE.test(text);
}

/**
 * Convert logical-order Arabic text to visual order for pdf-lib:
 * reverse the word order, and inside each Arabic word convert letters
 * to their contextual presentation forms and reverse the characters.
 * Latin words / digits keep their own order inside their word slot, so
 * e.g. "دورة التمريض 101" renders with 101 at the left end, as in RTL.
 * Limitation: digits glued inside an Arabic word (e.g. "التمريض101")
 * are reversed along with the word — keep numbers as separate words.
 */
export function toVisualArabic(text: string): string {
  return text
    .split(/(\s+)/)
    .reverse()
    .map((token) =>
      hasArabic(token) ? [...ArabicShaper.convertArabic(token)].reverse().join("") : token,
    )
    .join("");
}

/** Previous behaviour: drop every non-ASCII character (Helvetica has no Arabic glyphs). */
export function stripToAscii(text: string): string {
  return text.replace(/[^\x20-\x7E]/g, "").trim();
}

function pickCourseTitle(titleAr: string | null | undefined, titleEn: string | null | undefined): string {
  if (titleAr && hasArabic(titleAr)) return titleAr;
  return titleEn || titleAr || "Nursing course";
}

const FONT_DIR = path.join(process.cwd(), "lib", "fonts");

let cachedFontBytes: { regular: Uint8Array; bold: Uint8Array } | null = null;

async function loadFontBytes(): Promise<{ regular: Uint8Array; bold: Uint8Array }> {
  if (!cachedFontBytes) {
    const [regular, bold] = await Promise.all([
      fs.readFile(path.join(FONT_DIR, "Amiri-Regular.ttf")),
      fs.readFile(path.join(FONT_DIR, "Amiri-Bold.ttf")),
    ]);
    cachedFontBytes = { regular, bold };
  }
  return cachedFontBytes;
}

interface PdfFonts {
  arabic: PDFFont | null;
  arabicBold: PDFFont | null;
  latin: PDFFont;
  latinBold: PDFFont;
}

async function embedFonts(pdf: PDFDocument): Promise<PdfFonts> {
  const latin = await pdf.embedFont(StandardFonts.Helvetica);
  const latinBold = await pdf.embedFont(StandardFonts.HelveticaBold);
  try {
    pdf.registerFontkit(fontkit);
    const bytes = await loadFontBytes();
    const arabic = await pdf.embedFont(bytes.regular);
    const arabicBold = await pdf.embedFont(bytes.bold);
    return { arabic, arabicBold, latin, latinBold };
  } catch (error) {
    // Degraded but working: Latin-only PDF, Arabic stripped (old behaviour).
    console.error("[certificate-pdf] Arabic font unavailable, falling back to Latin-only PDF:", error);
    return { arabic: null, arabicBold: null, latin, latinBold };
  }
}

function drawCentered(page: PDFPage, text: string, y: number, size: number, font: PDFFont, color: ReturnType<typeof rgb>): void {
  const width = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: (PAGE_WIDTH - width) / 2, y, size, font, color });
}

/** Draw one centred line, using the Amiri font (shaped) when the text is Arabic. */
function drawCenteredBidi(
  page: PDFPage,
  rawText: string,
  y: number,
  size: number,
  fonts: PdfFonts,
  bold: boolean,
  color: ReturnType<typeof rgb>,
): void {
  if (hasArabic(rawText)) {
    const arabicFont = bold ? fonts.arabicBold : fonts.arabic;
    if (arabicFont) {
      drawCentered(page, toVisualArabic(rawText), y, size, arabicFont, color);
      return;
    }
    // No Arabic font: fall back to ASCII-stripped Latin (previous behaviour).
    drawCentered(page, stripToAscii(rawText) || "Nurse Academy learner", y, size, bold ? fonts.latinBold : fonts.latin, color);
    return;
  }
  drawCentered(page, rawText, y, size, bold ? fonts.latinBold : fonts.latin, color);
}

export async function buildCertificatePdf(data: CertificatePdfData): Promise<Uint8Array> {
  const pdf = await PDFDocument.create();
  const fonts = await embedFonts(pdf);
  const page = pdf.addPage([PAGE_WIDTH, PAGE_HEIGHT]);

  page.drawRectangle({ x: 0, y: 0, width: PAGE_WIDTH, height: PAGE_HEIGHT, color: rgb(0.96, 0.95, 0.99) });
  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: rgb(0.42, 0.36, 0.82), borderWidth: 3, color: rgb(1, 1, 1), opacity: 0.92 });

  drawCentered(page, "NURSE ACADEMY", 505, 27, fonts.latinBold, COLOR_HEADING);
  drawCentered(page, "CERTIFICATE OF COMPLETION", 463, 18, fonts.latin, COLOR_BODY);
  drawCenteredBidi(page, "شهادة إتمام", 432, 20, fonts, true, COLOR_HEADING);
  drawCentered(page, "This certificate is proudly presented to", 402, 13, fonts.latin, COLOR_MUTED);
  drawCenteredBidi(page, "منحت هذه الشهادة إلى", 382, 13, fonts, false, COLOR_MUTED);

  const recipient = (data.recipientName || "Nurse Academy learner").trim().slice(0, 70) || "Nurse Academy learner";
  drawCenteredBidi(page, recipient, 348, 25, fonts, true, COLOR_DARK);

  drawCentered(page, "for successfully completing", 308, 14, fonts.latin, COLOR_BODY);
  const courseTitle = pickCourseTitle(data.courseTitleAr, data.courseTitleEn).trim().slice(0, 74) || "Nursing course";
  drawCenteredBidi(page, courseTitle, 282, 16, fonts, true, COLOR_BODY);

  page.drawText(`Certificate number: ${data.certificateNumber}`, { x: 70, y: 85, size: 11, font: fonts.latin, color: COLOR_BODY });
  page.drawText(`Issued: ${new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(new Date(data.issuedAt))}`, { x: 70, y: 62, size: 11, font: fonts.latin, color: COLOR_BODY });

  const qrDataUrl = await QRCode.toDataURL(data.verifyUrl, { margin: 1, width: 110 });
  const qrBytes = Buffer.from(qrDataUrl.split(",")[1], "base64");
  const qr = await pdf.embedPng(qrBytes);
  page.drawImage(qr, { x: 700, y: 55, width: 82, height: 82 });
  page.drawText("Scan to verify", { x: 700, y: 42, size: 9, font: fonts.latin, color: COLOR_MUTED });

  return pdf.save();
}
