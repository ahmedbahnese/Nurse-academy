"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";

export type OpportunityType =
  | "scholarship"
  | "external_course"
  | "training"
  | "conference"
  | "professional_development"
  | "job";

export type OpportunityStatus = "draft" | "published" | "expired" | "archived";

const OPPORTUNITY_TYPES: OpportunityType[] = [
  "scholarship",
  "external_course",
  "training",
  "conference",
  "professional_development",
  "job"
];

const OPPORTUNITY_STATUSES: OpportunityStatus[] = ["draft", "published", "expired", "archived"];

function value(formData: FormData, key: string) {
  const item = formData.get(key);
  return typeof item === "string" ? item.trim() : "";
}

function validUuid(value: string) {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(value);
}

function validType(value: string): value is OpportunityType {
  return (OPPORTUNITY_TYPES as string[]).includes(value);
}

function validStatus(value: string): value is OpportunityStatus {
  return (OPPORTUNITY_STATUSES as string[]).includes(value);
}

/** Parses an optional date/datetime input into an ISO string, or null when blank. Returns undefined when unparseable. */
function optionalDate(raw: string): string | null | undefined {
  if (!raw) return null;
  const parsed = new Date(raw);
  if (Number.isNaN(parsed.getTime())) return undefined;
  return parsed.toISOString();
}

type OpportunityFields = {
  title_ar: string;
  title_en: string;
  description_ar: string;
  description_en: string;
  opportunity_type: OpportunityType;
  country: string;
  specialty: string;
  deadline_at: string | null;
  source_url: string;
  source_name: string;
  verified_at: string | null;
  status: OpportunityStatus;
};

/**
 * Validates the form fields against the confirmed `public.opportunities`
 * columns (supabase/migrations/20261124101500_platform_modules_and_rls.sql).
 * Free-only: the table has no price/payment/commission column, and none is
 * accepted here.
 */
function opportunityFields(formData: FormData): OpportunityFields | null {
  const deadline_at = optionalDate(value(formData, "deadline_at"));
  const verified_at = optionalDate(value(formData, "verified_at"));
  const statusRaw = value(formData, "status");
  const typeRaw = value(formData, "opportunity_type");
  const sourceUrl = value(formData, "source_url").slice(0, 500);
  const fields = {
    title_ar: value(formData, "title_ar").slice(0, 160),
    title_en: value(formData, "title_en").slice(0, 160),
    description_ar: value(formData, "description_ar").slice(0, 5000),
    description_en: value(formData, "description_en").slice(0, 5000),
    country: value(formData, "country").slice(0, 100),
    specialty: value(formData, "specialty").slice(0, 100),
    source_name: value(formData, "source_name").slice(0, 100),
    source_url: sourceUrl,
    deadline_at,
    verified_at
  };
  if (
    !fields.title_ar ||
    !fields.title_en ||
    !validType(typeRaw) ||
    !validStatus(statusRaw) ||
    !/^https:\/\//.test(sourceUrl) ||
    deadline_at === undefined ||
    verified_at === undefined
  ) {
    return null;
  }
  return { ...fields, opportunity_type: typeRaw, status: statusRaw, deadline_at, verified_at };
}

/**
 * Publish gate (matches the public page promise: only opportunities with an
 * official source and a verification date are published). The DB already
 * requires source_url to be https://, so the gate here is the verified_at
 * date plus the https:// source check.
 */
function publishable(fields: Pick<OpportunityFields, "source_url" | "verified_at">) {
  return /^https:\/\//.test(fields.source_url) && Boolean(fields.verified_at);
}

function revalidateOpportunities() {
  revalidatePath("/admin/opportunities");
  revalidatePath("/opportunities");
}

export async function createOpportunityAction(formData: FormData) {
  const admin = await requireRole("admin");
  const fields = opportunityFields(formData);
  if (!fields) redirect("/admin/opportunities?status=invalid-opportunity");
  if (fields.status === "published" && !publishable(fields)) {
    redirect("/admin/opportunities?status=publish-incomplete");
  }
  const supabase = await createClient();
  const { error } = await supabase.from("opportunities").insert({ ...fields, created_by: admin.id });
  if (error) redirect("/admin/opportunities?status=opportunity-error");
  revalidateOpportunities();
  redirect("/admin/opportunities?status=opportunity-saved");
}

export async function updateOpportunityAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "opportunity_id");
  const fields = opportunityFields(formData);
  if (!validUuid(id) || !fields) redirect("/admin/opportunities?status=invalid-opportunity");
  if (fields.status === "published" && !publishable(fields)) {
    redirect("/admin/opportunities?status=publish-incomplete");
  }
  const supabase = await createClient();
  const { error } = await supabase
    .from("opportunities")
    .update({ ...fields, updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect("/admin/opportunities?status=opportunity-error");
  revalidateOpportunities();
  redirect("/admin/opportunities?status=opportunity-saved");
}

export async function publishOpportunityAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "opportunity_id");
  if (!validUuid(id)) redirect("/admin/opportunities?status=invalid-opportunity");
  const supabase = await createClient();
  const { data } = await supabase.from("opportunities").select("source_url,verified_at").eq("id", id).maybeSingle();
  if (!data || !publishable({ source_url: data.source_url ?? "", verified_at: data.verified_at })) {
    redirect("/admin/opportunities?status=publish-incomplete");
  }
  const { error } = await supabase
    .from("opportunities")
    .update({ status: "published", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect("/admin/opportunities?status=opportunity-error");
  revalidateOpportunities();
  redirect("/admin/opportunities?status=opportunity-saved");
}

export async function unpublishOpportunityAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "opportunity_id");
  if (!validUuid(id)) redirect("/admin/opportunities?status=invalid-opportunity");
  const supabase = await createClient();
  const { error } = await supabase
    .from("opportunities")
    .update({ status: "draft", updated_at: new Date().toISOString() })
    .eq("id", id);
  if (error) redirect("/admin/opportunities?status=opportunity-error");
  revalidateOpportunities();
  redirect("/admin/opportunities?status=opportunity-saved");
}

export async function deleteOpportunityAction(formData: FormData) {
  await requireRole("admin");
  const id = value(formData, "opportunity_id");
  if (!validUuid(id)) redirect("/admin/opportunities?status=invalid-opportunity");
  const supabase = await createClient();
  const { error } = await supabase.from("opportunities").delete().eq("id", id);
  if (error) redirect("/admin/opportunities?status=opportunity-error");
  revalidateOpportunities();
  redirect("/admin/opportunities?status=opportunity-deleted");
}
