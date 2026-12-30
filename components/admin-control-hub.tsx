"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ADMIN_HUB_GROUPS, ADMIN_HUB_ITEMS, filterAdminHubItems } from "@/lib/admin-hub";
import { useLanguage } from "@/components/language-provider";
import { GlassBadge } from "@/components/glass-ui";

/**
 * Batch 26 — complete admin control hub. Grouped cards for every admin
 * surface that exists in the repo (inventory + route existence enforced
 * by tests/admin-hub.test.ts), with a client search filter. Counts are
 * real server-loaded numbers; a failed count arrives as null and shows
 * "—", never zero.
 */
export function AdminControlHub({ counts }: { counts: Record<string, number | null> }) {
  const { locale } = useLanguage();
  const ar = locale === "ar";
  const [query, setQuery] = useState("");
  const visible = useMemo(() => filterAdminHubItems(ADMIN_HUB_ITEMS, query), [query]);

  return (
    <div className="b26-hub" dir={ar ? "rtl" : "ltr"}>
      <label className="b26-hub-search">
        <span className="sr-only">{ar ? "ابحث في أدوات التحكم" : "Search control tools"}</span>
        <input
          type="search"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder={ar ? "ابحث: وسائط، إعلانات، مستخدمون، وحدات…" : "Search: media, announcement, users, modules…"}
        />
        {query && (
          <button type="button" className="b26-hub-clear" onClick={() => setQuery("")}>
            {ar ? "مسح" : "Clear"}
          </button>
        )}
      </label>
      <p className="b26-hub-count" role="status">
        {ar
          ? `${visible.length} من ${ADMIN_HUB_ITEMS.length} أداة تحكم`
          : `${visible.length} of ${ADMIN_HUB_ITEMS.length} control tools`}
      </p>

      {visible.length === 0 ? (
        <div className="b26-empty">
          <strong>{ar ? "لا توجد أداة مطابقة" : "No matching tool"}</strong>
          <p>{ar ? "جرّب كلمة أخرى، أو امسح البحث لعرض كل الأدوات." : "Try another word, or clear the search to see every tool."}</p>
          <button type="button" className="button button-secondary button-small" onClick={() => setQuery("")}>
            {ar ? "عرض كل الأدوات" : "Show all tools"}
          </button>
        </div>
      ) : (
        ADMIN_HUB_GROUPS.map((group) => {
          const items = visible.filter((item) => item.group === group.id);
          if (items.length === 0) return null;
          return (
            <section key={group.id} className="b26-hub-group" aria-labelledby={`b26-group-${group.id}`}>
              <h2 id={`b26-group-${group.id}`}>{ar ? group.titleAr : group.titleEn}</h2>
              <div className="b26-hub-grid">
                {items.map((item) => {
                  const count = item.countKey ? counts[item.countKey] : undefined;
                  return (
                    <Link key={item.href} href={item.href} className="b26-hub-card">
                      <span className="b26-hub-card-top">
                        <strong>{ar ? item.titleAr : item.titleEn}</strong>
                        {item.countKey && (
                          <GlassBadge>
                            {count === null || count === undefined ? "—" : count}{" "}
                            {ar ? item.countLabelAr : item.countLabelEn}
                          </GlassBadge>
                        )}
                      </span>
                      <span className="b26-hub-desc">{ar ? item.descAr : item.descEn}</span>
                      <span className="b26-hub-open">
                        {ar ? "فتح" : "Open"} <span aria-hidden="true">{ar ? "←" : "→"}</span>
                      </span>
                    </Link>
                  );
                })}
              </div>
            </section>
          );
        })
      )}
    </div>
  );
}
