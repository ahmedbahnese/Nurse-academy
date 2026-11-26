import { PDFDocument, StandardFonts, rgb } from "pdf-lib";
import QRCode from "qrcode";
import { createClient } from "@/lib/supabase/server";
import { SITE_URL } from "@/lib/seo";

export const dynamic = "force-dynamic";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data: certificate, error } = await supabase.from("certificates").select("id,certificate_number,issued_at,revoked_at,student_id,profiles(display_name,email),courses(title_ar,title_en)").eq("id", id).maybeSingle();
  if (error || !certificate || certificate.revoked_at) return new Response("Certificate not available", { status: 404 });
  const profile = Array.isArray(certificate.profiles) ? certificate.profiles[0] : certificate.profiles;
  const course = Array.isArray(certificate.courses) ? certificate.courses[0] : certificate.courses;
  const pdf = await PDFDocument.create();
  const page = pdf.addPage([842, 595]);
  const regular = await pdf.embedFont(StandardFonts.Helvetica);
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold);
  page.drawRectangle({ x: 0, y: 0, width: 842, height: 595, color: rgb(0.96, 0.95, 0.99) });
  page.drawRectangle({ x: 24, y: 24, width: 794, height: 547, borderColor: rgb(0.42, 0.36, 0.82), borderWidth: 3, color: rgb(1, 1, 1), opacity: 0.92 });
  page.drawText("NURSE ACADEMY", { x: 300, y: 505, size: 27, font: bold, color: rgb(0.32, 0.25, 0.65) });
  page.drawText("CERTIFICATE OF COMPLETION", { x: 278, y: 463, size: 18, font: regular, color: rgb(0.35, 0.34, 0.42) });
  page.drawText("This certificate is proudly presented to", { x: 296, y: 405, size: 13, font: regular, color: rgb(0.42, 0.4, 0.48) });
  const recipient = String(profile?.display_name || profile?.email || "Nurse Academy learner").replace(/[^\x20-\x7E]/g, "").trim() || "Nurse Academy learner";
  const courseTitle = String(course?.title_en || course?.title_ar || "Nursing course").replace(/[^\x20-\x7E]/g, "").trim() || "Nursing course";
  page.drawText(recipient.slice(0, 70), { x: 260, y: 355, size: 25, font: bold, color: rgb(0.18, 0.16, 0.25) });
  page.drawText(`for successfully completing: ${courseTitle.slice(0, 74)}`, { x: 190, y: 310, size: 14, font: regular, color: rgb(0.35, 0.34, 0.42) });
  page.drawText(`Certificate number: ${certificate.certificate_number}`, { x: 70, y: 85, size: 11, font: regular, color: rgb(0.35, 0.34, 0.42) });
  page.drawText(`Issued: ${new Intl.DateTimeFormat("en-US", { dateStyle: "long" }).format(new Date(certificate.issued_at))}`, { x: 70, y: 62, size: 11, font: regular, color: rgb(0.35, 0.34, 0.42) });
  const verifyUrl = `${SITE_URL}/certificates/verify?number=${encodeURIComponent(certificate.certificate_number)}`;
  const qrDataUrl = await QRCode.toDataURL(verifyUrl, { margin: 1, width: 110 });
  const qrBytes = Buffer.from(qrDataUrl.split(",")[1], "base64");
  const qr = await pdf.embedPng(qrBytes);
  page.drawImage(qr, { x: 700, y: 55, width: 82, height: 82 });
  page.drawText("Scan to verify", { x: 700, y: 42, size: 9, font: regular, color: rgb(0.42, 0.4, 0.48) });
  const bytes = await pdf.save();
  return new Response(bytes as unknown as BodyInit, { status: 200, headers: { "Content-Type": "application/pdf", "Content-Disposition": `attachment; filename="${certificate.certificate_number}.pdf"`, "Cache-Control": "private, no-store" } });
}
