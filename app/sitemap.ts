import type { MetadataRoute } from "next";
import { createPublicClient } from "@/lib/supabase/public";
import { SITE_URL } from "@/lib/seo";

// Batch 31: ISR — sitemap data is public-only, so the cookie-free
// public client lets Next cache it instead of rebuilding per request.
export const revalidate = 3600;

const PAGE_SIZE = 500;
const MAX_ROWS = 50_000;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// Mirrors app/academies/[slug]/page.tsx: the detail page renders every
// academy whose status is NOT in this set, and 404s the rest. The sitemap
// must use the same predicate so it only lists slugs that resolve.
const NON_PUBLIC_ACADEMY_STATUSES = new Set(["draft", "archived", "suspended", "hidden", "disabled"]);

type SlugRow = { slug: string; updated_at: string | null; status?: string | null };

type PageResult<T> = { data: T[] | null; error: { message: string } | null };

/** Paginated fetch that stops (and keeps what it has) on the first error. */
async function fetchPaged<T>(
  label: string,
  // PromiseLike (not Promise): a PostgREST filter builder is thenable
  // but not a Promise, so it cannot satisfy a Promise<...> parameter.
  fetchPage: (from: number, to: number) => PromiseLike<PageResult<T>>
): Promise<T[]> {
  const rows: T[] = [];
  for (let offset = 0; offset < MAX_ROWS; offset += PAGE_SIZE) {
    const { data, error } = await fetchPage(offset, offset + PAGE_SIZE - 1);
    if (error) {
      console.error(`Unable to read ${label} for the sitemap:`, error.message);
      break;
    }
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) break;
  }
  return rows;
}

function slugEntry(
  basePath: string,
  row: SlugRow,
  changeFrequency: MetadataRoute.Sitemap[number]["changeFrequency"],
  priority: number
): MetadataRoute.Sitemap[number] | null {
  if (!row.slug || !SLUG_PATTERN.test(row.slug)) return null;
  const entry: MetadataRoute.Sitemap[number] = {
    url: `${SITE_URL}${basePath}/${row.slug}`,
    changeFrequency,
    priority
  };
  if (row.updated_at) {
    const lastModified = new Date(row.updated_at);
    if (!Number.isNaN(lastModified.getTime())) entry.lastModified = lastModified;
  }
  return entry;
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const entries: MetadataRoute.Sitemap = [
    { url: SITE_URL, changeFrequency: "weekly", priority: 1 },
    { url: `${SITE_URL}/catalog`, changeFrequency: "daily", priority: 0.9 },
    // Static public pages (batch 3): no DB rows behind them.
    { url: `${SITE_URL}/about`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/help`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/faq`, changeFrequency: "monthly", priority: 0.6 },
    { url: `${SITE_URL}/contact`, changeFrequency: "monthly", priority: 0.5 },
    { url: `${SITE_URL}/privacy`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/terms`, changeFrequency: "yearly", priority: 0.4 },
    { url: `${SITE_URL}/academies`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/instructors`, changeFrequency: "weekly", priority: 0.7 },
    { url: `${SITE_URL}/opportunities`, changeFrequency: "weekly", priority: 0.6 }
  ];

  // Each source is fail-soft and independent: a DB error in one source
  // logs and returns its partial entries without dropping the others.
  // No auth/dashboard/admin URLs are ever included.
  try {
    const supabase = createPublicClient();

    try {
      const courses = await fetchPaged<SlugRow>("published courses", (from, to) =>
        supabase
          .from("courses")
          .select("slug,updated_at")
          .eq("status", "published")
          .order("slug", { ascending: true })
          .range(from, to)
      );
      for (const course of courses) {
        const entry = slugEntry("/courses", course, "monthly", 0.7);
        if (entry) entries.push(entry);
      }
    } catch (error) {
      console.error("Unable to build the course sitemap:", error instanceof Error ? error.message : "unknown error");
    }

    try {
      const academies = await fetchPaged<SlugRow>("public academies", (from, to) =>
        supabase
          .from("academies")
          .select("slug,status,updated_at")
          .order("slug", { ascending: true })
          .range(from, to)
      );
      for (const academy of academies) {
        const status = typeof academy.status === "string" ? academy.status.toLowerCase() : "";
        if (status && NON_PUBLIC_ACADEMY_STATUSES.has(status)) continue;
        const entry = slugEntry("/academies", academy, "monthly", 0.6);
        if (entry) entries.push(entry);
      }
    } catch (error) {
      console.error("Unable to build the academy sitemap:", error instanceof Error ? error.message : "unknown error");
    }

    try {
      const pages = await fetchPaged<SlugRow>("published CMS pages", (from, to) =>
        supabase
          .from("cms_pages")
          .select("slug,updated_at")
          .eq("status", "published")
          .order("slug", { ascending: true })
          .range(from, to)
      );
      for (const page of pages) {
        const entry = slugEntry("/cms", page, "monthly", 0.5);
        if (entry) entries.push(entry);
      }
    } catch (error) {
      console.error("Unable to build the CMS sitemap:", error instanceof Error ? error.message : "unknown error");
    }
  } catch (error) {
    console.error("Unable to build the sitemap:", error instanceof Error ? error.message : "unknown error");
  }

  return entries;
}
