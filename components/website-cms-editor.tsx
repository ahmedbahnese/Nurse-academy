"use client";

// Website CMS editor (Batch 19) — tabs like Sahty's CMS, Nurse Academy
// lavender. All edits live in local state until «حفظ المسودة»; the
// preview iframe shows the SAVED draft; «نشر فوري» copies draft to
// published (visitors see it within the ISR window, immediately on
// dynamic pages). Server re-sanitizes everything on save.

import Link from "next/link";
import { useEffect, useMemo, useRef, useState, useTransition, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import {
  discardDraftAction,
  publishSettingsAction,
  saveDraftAction
} from "@/app/admin/website-cms/actions";
import { DragHandle, usePointerDrag } from "@/components/drag-reorder";
import { moveBy, reorderByTarget } from "@/lib/reorder";
import {
  SEO_PAGE_KEYS,
  type CmsLink,
  type HomepageSection,
  type SeoPageKey,
  type SiteSettings
} from "@/lib/site-settings";

const TABS = [
  { id: "preview", label: "المعاينة" },
  { id: "identity", label: "الهوية" },
  { id: "home", label: "الصفحة الرئيسية" },
  { id: "menu", label: "القائمة" },
  { id: "footer", label: "الفوتر" },
  { id: "seo", label: "SEO" },
  { id: "announcement", label: "الإعلانات" },
  { id: "notifications", label: "الإشعارات" },
  { id: "pages", label: "الصفحات" }
] as const;

type TabId = (typeof TABS)[number]["id"];

const SEO_LABELS: Record<SeoPageKey, string> = {
  home: "الرئيسية", catalog: "الدورات", academies: "الأكاديميات",
  instructors: "المدرسون", about: "عن المنصة", help: "المساعدة",
  faq: "الأسئلة الشائعة", contact: "تواصل معنا", privacy: "الخصوصية", terms: "الشروط"
};

function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="wcms-field">
      <span>{label}</span>
      {children}
      {hint ? <small>{hint}</small> : null}
    </label>
  );
}

function Text({
  value, onChange, dir, placeholder
}: {
  value: string;
  onChange: (value: string) => void;
  dir?: "rtl" | "ltr";
  placeholder?: string;
}) {
  return (
    <input
      type="text"
      value={value}
      dir={dir}
      placeholder={placeholder}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

function Area({
  value, onChange, dir, rows = 3
}: {
  value: string;
  onChange: (value: string) => void;
  dir?: "rtl" | "ltr";
  rows?: number;
}) {
  return <textarea value={value} dir={dir} rows={rows} onChange={(event) => onChange(event.target.value)} />;
}

function LinkListEditor({
  links, onChange, addLabel
}: {
  links: CmsLink[];
  onChange: (links: CmsLink[]) => void;
  addLabel: string;
}) {
  const update = (index: number, patch: Partial<CmsLink>) =>
    onChange(links.map((link, i) => (i === index ? { ...link, ...patch } : link)));
  const { draggingId, startDrag } = usePointerDrag();
  const linksRef = useRef(links);
  useEffect(() => { linksRef.current = links; }, [links]);
  const renumber = (next: CmsLink[]) => onChange(next.map((link, i) => ({ ...link, order: i + 1 })));
  const move = (index: number, delta: -1 | 1) => renumber(moveBy(links, index, delta));
  // Links have no stable id, so drag identity is the index; onMove
  // returns the dragged link's new index. Order persists via the
  // existing draft save (order field renumbered 1..N).
  const linkDrag = (index: number) => (event: React.PointerEvent) => {
    const snapshot = links;
    startDrag(event, String(index), "cmslink", (dragId, target) => {
      if (!target.targetId) return;
      const current = linksRef.current;
      const next = reorderByTarget(current, Number(dragId), Number(target.targetId), target.before);
      if (next === current) return dragId;
      renumber(next);
      return String(next.indexOf(current[Number(dragId)]));
    }, (_dragId, cancelled) => { if (cancelled) onChange(snapshot); });
  };
  return (
    <div className="wcms-list">
      {links.map((link, index) => (
        <div className="wcms-list-row" key={index} data-dnd-cmslink={index} style={draggingId === String(index) ? { opacity: 0.55 } : undefined}>
          <DragHandle label="اسحب الرابط لإعادة ترتيبه" onPointerDown={linkDrag(index)} />
          <Text value={link.labelAr} placeholder="الاسم بالعربي" onChange={(v) => update(index, { labelAr: v })} />
          <Text value={link.labelEn} dir="ltr" placeholder="English label" onChange={(v) => update(index, { labelEn: v })} />
          <Text value={link.url} dir="ltr" placeholder="/catalog أو https://…" onChange={(v) => update(index, { url: v })} />
          <label className="wcms-check">
            <input type="checkbox" checked={link.visible} onChange={(e) => update(index, { visible: e.target.checked })} />
            ظاهر
          </label>
          <div className="wcms-row-actions">
            <button type="button" onClick={() => move(index, -1)} aria-label="نقل لأعلى">↑</button>
            <button type="button" onClick={() => move(index, 1)} aria-label="نقل لأسفل">↓</button>
            <button type="button" onClick={() => onChange(links.filter((_, i) => i !== index))} aria-label="حذف">حذف</button>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={() => onChange([...links, { labelAr: "", labelEn: "", url: "/", visible: true, order: links.length + 1 }])}
      >
        {addLabel}
      </button>
    </div>
  );
}

export function WebsiteCmsEditor({
  initialDraft,
  published,
  draftUpdatedAt,
  publishedUpdatedAt,
  initiallyDirty
}: {
  initialDraft: SiteSettings;
  published: SiteSettings;
  draftUpdatedAt: string | null;
  publishedUpdatedAt: string | null;
  initiallyDirty: boolean;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<TabId>("preview");
  const [draft, setDraft] = useState<SiteSettings>(initialDraft);
  const [savedJson, setSavedJson] = useState(() => JSON.stringify(initialDraft));
  const [publishedJson] = useState(() => JSON.stringify(published));
  const [previewWidth, setPreviewWidth] = useState<"phone" | "desktop">("phone");
  const [previewKey, setPreviewKey] = useState(0);
  const [message, setMessage] = useState<string>("");
  const [pending, startTransition] = useTransition();

  const draftJson = useMemo(() => JSON.stringify(draft), [draft]);
  const unsaved = draftJson !== savedJson;
  const dirtyVsPublished = savedJson !== publishedJson || initiallyDirty;

  const patch = <K extends keyof SiteSettings>(key: K, value: SiteSettings[K]) =>
    setDraft((current) => ({ ...current, [key]: value }));

  const run = (action: () => Promise<{ ok: boolean; error?: string }>, success: string, after?: () => void) => {
    setMessage("");
    startTransition(async () => {
      const result = await action();
      if (result.ok) {
        setMessage(success);
        after?.();
        router.refresh();
      } else {
        setMessage(`حدث خطأ: ${result.error ?? "غير معروف"}`);
      }
    });
  };

  const save = () =>
    run(() => saveDraftAction(draftJson), "تم حفظ المسودة. حدّث المعاينة لرؤيتها.", () => {
      setSavedJson(draftJson);
      setPreviewKey((key) => key + 1);
    });

  // Batch 33 one-click publish: the server saves the current draft and
  // publishes that exact content, so unsaved edits are never a dead end.
  const publish = () => {
    run(
      () => publishSettingsAction(draftJson),
      "تم النشر فورًا. الزوار يرون التعديلات الآن (الصفحات المخزنة خلال دقيقة).",
      () => {
        setSavedJson(draftJson);
        setPreviewKey((key) => key + 1);
      }
    );
  };

  const discard = () => {
    if (!window.confirm("تجاهل المسودة والرجوع للمنشور الحالي؟")) return;
    run(discardDraftAction, "تم تجاهل المسودة.", () => {
      setDraft(published);
      setSavedJson(publishedJson);
      setPreviewKey((key) => key + 1);
    });
  };

  const fmt = (value: string | null) =>
    value ? new Date(value).toLocaleString("ar-EG", { dateStyle: "medium", timeStyle: "short" }) : "—";

  const { identity, hero, footer, announcement, notifications } = draft;

  return (
    <div className="wcms">
      <div className="wcms-toolbar">
        <div className="wcms-status">
          <span>آخر حفظ للمسودة: {fmt(draftUpdatedAt)}</span>
          <span>آخر نشر: {fmt(publishedUpdatedAt)}</span>
          {unsaved ? <span className="wcms-badge wcms-badge-unsaved">تعديلات غير محفوظة</span> : null}
          {!unsaved && dirtyVsPublished ? <span className="wcms-badge">المسودة مختلفة عن المنشور</span> : null}
          {!unsaved && !dirtyVsPublished ? <span className="wcms-badge wcms-badge-clean">المسودة مطابقة للمنشور</span> : null}
        </div>
        <div className="wcms-actions">
          <button type="button" className="button button-secondary button-small" disabled={pending || !unsaved} onClick={save}>
            حفظ المسودة
          </button>
          <button type="button" className="button button-primary button-small" disabled={pending} onClick={publish}>
            نشر فوري
          </button>
          <button type="button" className="button button-secondary button-small" disabled={pending} onClick={discard}>
            تجاهل المسودة
          </button>
        </div>
      </div>
      {message ? <p className="wcms-message" role="status">{message}</p> : null}

      <div className="wcms-tabs" role="tablist" aria-label="أقسام إدارة محتوى الموقع">
        {TABS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={tab === item.id}
            className={tab === item.id ? "wcms-tab is-active" : "wcms-tab"}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === "preview" ? (
        <div className="wcms-panel">
          <p className="wcms-note">
            معاينة المسودة المحفوظة — لا يراها الزوار. احفظ المسودة أولًا ثم حدّث المعاينة.
          </p>
          <div className="wcms-preview-controls">
            <button type="button" className={previewWidth === "phone" ? "wcms-chip is-active" : "wcms-chip"} onClick={() => setPreviewWidth("phone")}>
              هاتف 390px
            </button>
            <button type="button" className={previewWidth === "desktop" ? "wcms-chip is-active" : "wcms-chip"} onClick={() => setPreviewWidth("desktop")}>
              سطح مكتب
            </button>
            <button type="button" className="wcms-chip" onClick={() => setPreviewKey((key) => key + 1)}>
              تحديث المعاينة
            </button>
          </div>
          <div className={previewWidth === "phone" ? "wcms-preview-frame is-phone" : "wcms-preview-frame"}>
            <iframe key={previewKey} src="/admin/website-cms/preview" title="معاينة مسودة الموقع" />
          </div>
        </div>
      ) : null}

      {tab === "identity" ? (
        <div className="wcms-panel wcms-grid">
          <Field label="اسم الموقع بالعربي"><Text value={identity.siteNameAr} onChange={(v) => patch("identity", { ...identity, siteNameAr: v })} /></Field>
          <Field label="Site name (English)"><Text value={identity.siteNameEn} dir="ltr" onChange={(v) => patch("identity", { ...identity, siteNameEn: v })} /></Field>
          <Field label="الشعار النصي بالعربي"><Text value={identity.taglineAr} onChange={(v) => patch("identity", { ...identity, taglineAr: v })} /></Field>
          <Field label="Tagline (English)"><Text value={identity.taglineEn} dir="ltr" onChange={(v) => patch("identity", { ...identity, taglineEn: v })} /></Field>
          <Field label="رابط الشعار (صورة)" hint="اتركه فارغًا لاستخدام شعار Nurse Academy الافتراضي.">
            <Text value={identity.logoUrl} dir="ltr" placeholder="https://… أو /logo.png" onChange={(v) => patch("identity", { ...identity, logoUrl: v })} />
          </Field>
          <Field label="رابط الأيقونة" hint="محفوظ للاستخدام في الهوية؛ أيقونة التطبيق الحالية تبقى كما هي.">
            <Text value={identity.iconUrl} dir="ltr" placeholder="https://… أو /icon.png" onChange={(v) => patch("identity", { ...identity, iconUrl: v })} />
          </Field>
          <Field label="اللون الأساسي">
            <span className="wcms-color">
              <input type="color" value={identity.primaryColor} onChange={(e) => patch("identity", { ...identity, primaryColor: e.target.value })} />
              <Text value={identity.primaryColor} dir="ltr" onChange={(v) => patch("identity", { ...identity, primaryColor: v })} />
            </span>
          </Field>
          <Field label="لون التمييز">
            <span className="wcms-color">
              <input type="color" value={identity.accentColor} onChange={(e) => patch("identity", { ...identity, accentColor: e.target.value })} />
              <Text value={identity.accentColor} dir="ltr" onChange={(v) => patch("identity", { ...identity, accentColor: v })} />
            </span>
          </Field>
        </div>
      ) : null}

      {tab === "home" ? (
        <div className="wcms-panel">
          <h2 className="wcms-heading">قسم البطل (Hero)</h2>
          <div className="wcms-grid">
            <Field label="نص صغير أعلى العنوان (عربي)"><Text value={hero.eyebrowAr} onChange={(v) => patch("hero", { ...hero, eyebrowAr: v })} /></Field>
            <Field label="Eyebrow (English)"><Text value={hero.eyebrowEn} dir="ltr" onChange={(v) => patch("hero", { ...hero, eyebrowEn: v })} /></Field>
            <Field label="العنوان الرئيسي (عربي)"><Text value={hero.titleAr} onChange={(v) => patch("hero", { ...hero, titleAr: v })} /></Field>
            <Field label="Main title (English)"><Text value={hero.titleEn} dir="ltr" onChange={(v) => patch("hero", { ...hero, titleEn: v })} /></Field>
            <Field label="النص التعريفي (عربي)"><Area value={hero.bodyAr} onChange={(v) => patch("hero", { ...hero, bodyAr: v })} /></Field>
            <Field label="Intro text (English)"><Area value={hero.bodyEn} dir="ltr" onChange={(v) => patch("hero", { ...hero, bodyEn: v })} /></Field>
            <Field label="زر رئيسي (عربي)"><Text value={hero.primaryLabelAr} onChange={(v) => patch("hero", { ...hero, primaryLabelAr: v })} /></Field>
            <Field label="Primary button (English)"><Text value={hero.primaryLabelEn} dir="ltr" onChange={(v) => patch("hero", { ...hero, primaryLabelEn: v })} /></Field>
            <Field label="رابط الزر الرئيسي"><Text value={hero.primaryUrl} dir="ltr" onChange={(v) => patch("hero", { ...hero, primaryUrl: v })} /></Field>
            <Field label="زر ثانوي (عربي)"><Text value={hero.secondaryLabelAr} onChange={(v) => patch("hero", { ...hero, secondaryLabelAr: v })} /></Field>
            <Field label="Secondary button (English)"><Text value={hero.secondaryLabelEn} dir="ltr" onChange={(v) => patch("hero", { ...hero, secondaryLabelEn: v })} /></Field>
            <Field label="رابط الزر الثانوي"><Text value={hero.secondaryUrl} dir="ltr" onChange={(v) => patch("hero", { ...hero, secondaryUrl: v })} /></Field>
            <Field label="صورة البطل (رابط)" hint="فارغ = الرسمة الافتراضية.">
              <Text value={hero.imageUrl} dir="ltr" placeholder="https://…" onChange={(v) => patch("hero", { ...hero, imageUrl: v })} />
            </Field>
          </div>

          <h2 className="wcms-heading">أقسام إضافية في الصفحة الرئيسية</h2>
          <p className="wcms-note">
            تظهر بعد قسم البطل وقبل الدورات المنشورة فعليًا. أي رقم أو ادعاء يحتاج رابط مصدر موثوق،
            ولن يظهر الرقم بدونه.
          </p>
          <SectionsEditor sections={draft.sections} onChange={(sections) => patch("sections", sections)} />
        </div>
      ) : null}

      {tab === "menu" ? (
        <div className="wcms-panel">
          <p className="wcms-note">روابط القائمة العلوية: إضافة وإعادة تسمية وترتيب وإظهار/إخفاء.</p>
          <LinkListEditor links={draft.menu} addLabel="إضافة رابط للقائمة" onChange={(menu) => patch("menu", menu)} />
        </div>
      ) : null}

      {tab === "footer" ? (
        <div className="wcms-panel">
          <div className="wcms-grid">
            <Field label="نبذة الفوتر (عربي)"><Area value={footer.aboutAr} onChange={(v) => patch("footer", { ...footer, aboutAr: v })} /></Field>
            <Field label="Footer about (English)"><Area value={footer.aboutEn} dir="ltr" onChange={(v) => patch("footer", { ...footer, aboutEn: v })} /></Field>
            <Field label="ملحوظة الفوتر (عربي)"><Area value={footer.noteAr} onChange={(v) => patch("footer", { ...footer, noteAr: v })} /></Field>
            <Field label="Footer note (English)"><Area value={footer.noteEn} dir="ltr" onChange={(v) => patch("footer", { ...footer, noteEn: v })} /></Field>
            <Field label="بريد التواصل"><Text value={footer.contactEmail} dir="ltr" placeholder="name@example.com" onChange={(v) => patch("footer", { ...footer, contactEmail: v })} /></Field>
            <Field label="هاتف التواصل"><Text value={footer.contactPhone} dir="ltr" placeholder="+20…" onChange={(v) => patch("footer", { ...footer, contactPhone: v })} /></Field>
          </div>
          <h2 className="wcms-heading">روابط التواصل الاجتماعي</h2>
          <div className="wcms-grid">
            {(Object.keys(footer.socials) as Array<keyof typeof footer.socials>).map((key) => (
              <Field key={key} label={key}>
                <Text
                  value={footer.socials[key]}
                  dir="ltr"
                  placeholder="https://…"
                  onChange={(v) => patch("footer", { ...footer, socials: { ...footer.socials, [key]: v } })}
                />
              </Field>
            ))}
          </div>
          <h2 className="wcms-heading">روابط الفوتر</h2>
          <LinkListEditor links={footer.links} addLabel="إضافة رابط" onChange={(links) => patch("footer", { ...footer, links })} />
          <h2 className="wcms-heading">روابط قانونية</h2>
          <LinkListEditor links={footer.legalLinks} addLabel="إضافة رابط قانوني" onChange={(legalLinks) => patch("footer", { ...footer, legalLinks })} />
        </div>
      ) : null}

      {tab === "seo" ? (
        <div className="wcms-panel">
          <p className="wcms-note">
            اترك الحقل فارغًا لاستخدام النص الافتراضي للصفحة. صفحات الحساب والصفحات الخاصة
            تبقى دائمًا خارج فهرسة محركات البحث مهما كانت الإعدادات هنا.
          </p>
          {SEO_PAGE_KEYS.map((key) => {
            const page = draft.seo[key];
            const set = (patchPage: Partial<typeof page>) =>
              patch("seo", { ...draft.seo, [key]: { ...page, ...patchPage } });
            return (
              <div className="wcms-card" key={key}>
                <h3>{SEO_LABELS[key]} <small dir="ltr">/{key === "home" ? "" : key}</small></h3>
                <div className="wcms-grid">
                  <Field label="عنوان الصفحة (عربي)"><Text value={page.titleAr} onChange={(v) => set({ titleAr: v })} /></Field>
                  <Field label="Page title (English)"><Text value={page.titleEn} dir="ltr" onChange={(v) => set({ titleEn: v })} /></Field>
                  <Field label="وصف الصفحة (عربي)"><Area value={page.descriptionAr} rows={2} onChange={(v) => set({ descriptionAr: v })} /></Field>
                  <Field label="Description (English)"><Area value={page.descriptionEn} dir="ltr" rows={2} onChange={(v) => set({ descriptionEn: v })} /></Field>
                  <Field label="صورة المشاركة (رابط)"><Text value={page.ogImage} dir="ltr" placeholder="https://…" onChange={(v) => set({ ogImage: v })} /></Field>
                  <label className="wcms-check wcms-check-block">
                    <input type="checkbox" checked={page.indexable} onChange={(e) => set({ indexable: e.target.checked })} />
                    السماح بفهرسة الصفحة في محركات البحث
                  </label>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      {tab === "announcement" ? (
        <div className="wcms-panel wcms-grid">
          <label className="wcms-check wcms-check-block">
            <input
              type="checkbox"
              checked={announcement.enabled}
              onChange={(e) => patch("announcement", { ...announcement, enabled: e.target.checked })}
            />
            إظهار شريط الإعلان
          </label>
          <Field label="مستوى الأهمية">
            <select
              value={announcement.level}
              onChange={(e) => patch("announcement", { ...announcement, level: e.target.value as typeof announcement.level })}
            >
              <option value="info">معلومة</option>
              <option value="warning">تنبيه</option>
              <option value="urgent">عاجل</option>
            </select>
          </Field>
          <Field label="نص الإعلان (عربي)"><Area value={announcement.textAr} rows={2} onChange={(v) => patch("announcement", { ...announcement, textAr: v })} /></Field>
          <Field label="Announcement text (English)"><Area value={announcement.textEn} dir="ltr" rows={2} onChange={(v) => patch("announcement", { ...announcement, textEn: v })} /></Field>
          <Field label="رابط الإعلان"><Text value={announcement.linkUrl} dir="ltr" placeholder="/catalog" onChange={(v) => patch("announcement", { ...announcement, linkUrl: v })} /></Field>
          <Field label="نص الرابط (عربي)"><Text value={announcement.linkLabelAr} onChange={(v) => patch("announcement", { ...announcement, linkLabelAr: v })} /></Field>
          <Field label="Link label (English)"><Text value={announcement.linkLabelEn} dir="ltr" onChange={(v) => patch("announcement", { ...announcement, linkLabelEn: v })} /></Field>
          <Field label="الجمهور">
            <select
              value={announcement.audience}
              onChange={(e) => patch("announcement", { ...announcement, audience: e.target.value as typeof announcement.audience })}
            >
              <option value="all">الكل</option>
              <option value="guests">الزوار فقط (غير المسجلين)</option>
              <option value="students">المسجلون فقط</option>
            </select>
          </Field>
          <Field label="يبدأ في" hint="فارغ = يبدأ فورًا عند النشر.">
            <input
              type="datetime-local"
              value={announcement.startsAt ? announcement.startsAt.slice(0, 16) : ""}
              onChange={(e) => patch("announcement", { ...announcement, startsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })}
            />
          </Field>
          <Field label="ينتهي في" hint="فارغ = بدون نهاية.">
            <input
              type="datetime-local"
              value={announcement.endsAt ? announcement.endsAt.slice(0, 16) : ""}
              onChange={(e) => patch("announcement", { ...announcement, endsAt: e.target.value ? new Date(e.target.value).toISOString() : "" })}
            />
          </Field>
        </div>
      ) : null}

      {tab === "notifications" ? (
        <div className="wcms-panel">
          <p className="wcms-note">
            قوالب نصوص الإشعارات تُحفظ هنا للمراجعة والتعديل. ملحوظة صريحة: الإشعارات الحالية
            داخل المنصة تستخدم نصوصها المدمجة، وهذه القوالب لا تُرسل تلقائيًا بعد — ربطها
            بمنتجي الإشعارات خطوة لاحقة منفصلة.
          </p>
          <div className="wcms-grid">
            <Field label="رسالة الترحيب (عربي)"><Area value={notifications.welcomeAr} onChange={(v) => patch("notifications", { ...notifications, welcomeAr: v })} /></Field>
            <Field label="Welcome message (English)"><Area value={notifications.welcomeEn} dir="ltr" onChange={(v) => patch("notifications", { ...notifications, welcomeEn: v })} /></Field>
            <Field label="رسالة التسجيل في دورة (عربي)"><Area value={notifications.enrollmentAr} onChange={(v) => patch("notifications", { ...notifications, enrollmentAr: v })} /></Field>
            <Field label="Enrollment message (English)"><Area value={notifications.enrollmentEn} dir="ltr" onChange={(v) => patch("notifications", { ...notifications, enrollmentEn: v })} /></Field>
            <Field label="رسالة اجتياز الامتحان (عربي)"><Area value={notifications.examPassedAr} onChange={(v) => patch("notifications", { ...notifications, examPassedAr: v })} /></Field>
            <Field label="Exam passed message (English)"><Area value={notifications.examPassedEn} dir="ltr" onChange={(v) => patch("notifications", { ...notifications, examPassedEn: v })} /></Field>
            <Field label="رسالة الشهادة (عربي)"><Area value={notifications.certificateAr} onChange={(v) => patch("notifications", { ...notifications, certificateAr: v })} /></Field>
            <Field label="Certificate message (English)"><Area value={notifications.certificateEn} dir="ltr" onChange={(v) => patch("notifications", { ...notifications, certificateEn: v })} /></Field>
          </div>
        </div>
      ) : null}

      {tab === "pages" ? (
        <div className="wcms-panel">
          <p className="wcms-note">
            الصفحات النصية (مسودة/منشورة/مؤرشفة) تُدار من محرر الصفحات الحالي كما هي.
          </p>
          <Link href="/admin/cms" className="button button-primary button-small">فتح محرر الصفحات</Link>
        </div>
      ) : null}
    </div>
  );
}

function SectionsEditor({
  sections, onChange
}: {
  sections: HomepageSection[];
  onChange: (sections: HomepageSection[]) => void;
}) {
  const update = (index: number, patchSection: Partial<HomepageSection>) =>
    onChange(sections.map((section, i) => (i === index ? { ...section, ...patchSection } : section)));
  const { draggingId, startDrag } = usePointerDrag();
  const sectionsRef = useRef(sections);
  useEffect(() => { sectionsRef.current = sections; }, [sections]);
  const renumber = (next: HomepageSection[]) => onChange(next.map((section, i) => ({ ...section, order: i + 1 })));
  const move = (index: number, delta: -1 | 1) => renumber(moveBy(sections, index, delta));
  const sectionDrag = (section: HomepageSection) => (event: React.PointerEvent) => {
    const snapshot = sections;
    startDrag(event, section.id, "cmssection", (dragId, target) => {
      if (!target.targetId) return;
      const current = sectionsRef.current;
      const next = reorderByTarget(
        current,
        current.findIndex((entry) => entry.id === dragId),
        current.findIndex((entry) => entry.id === target.targetId),
        target.before
      );
      if (next !== current) renumber(next);
    }, (_dragId, cancelled) => { if (cancelled) onChange(snapshot); });
  };
  return (
    <div className="wcms-list">
      {sections.map((section, index) => (
        <div className="wcms-card" key={section.id} data-dnd-cmssection={section.id} style={draggingId === section.id ? { opacity: 0.55 } : undefined}>
          <div className="wcms-card-head">
            <DragHandle label="اسحب القسم لإعادة ترتيبه" onPointerDown={sectionDrag(section)} />
            <strong>قسم {index + 1}</strong>
            <label className="wcms-check">
              <input type="checkbox" checked={section.visible} onChange={(e) => update(index, { visible: e.target.checked })} />
              ظاهر
            </label>
            <div className="wcms-row-actions">
              <button type="button" onClick={() => move(index, -1)} aria-label="نقل لأعلى">↑</button>
              <button type="button" onClick={() => move(index, 1)} aria-label="نقل لأسفل">↓</button>
              <button type="button" onClick={() => onChange(sections.filter((_, i) => i !== index))}>حذف</button>
            </div>
          </div>
          <div className="wcms-grid">
            <Field label="نوع القسم">
              <select value={section.type} onChange={(e) => update(index, { type: e.target.value as HomepageSection["type"] })}>
                <option value="features">مميزات</option>
                <option value="cards">بطاقة</option>
                <option value="text">نص</option>
                <option value="cta">دعوة لاتخاذ إجراء</option>
                <option value="hero">بطل</option>
              </select>
            </Field>
            <Field label="العنوان (عربي)"><Text value={section.titleAr} onChange={(v) => update(index, { titleAr: v })} /></Field>
            <Field label="Title (English)"><Text value={section.titleEn} dir="ltr" onChange={(v) => update(index, { titleEn: v })} /></Field>
            <Field label="النص (عربي)"><Area value={section.bodyAr} onChange={(v) => update(index, { bodyAr: v })} /></Field>
            <Field label="Body (English)"><Area value={section.bodyEn} dir="ltr" onChange={(v) => update(index, { bodyEn: v })} /></Field>
            <Field label="صورة (رابط)"><Text value={section.imageUrl} dir="ltr" placeholder="https://…" onChange={(v) => update(index, { imageUrl: v })} /></Field>
            <Field label="نص الرابط (عربي)"><Text value={section.linkLabelAr} onChange={(v) => update(index, { linkLabelAr: v })} /></Field>
            <Field label="Link label (English)"><Text value={section.linkLabelEn} dir="ltr" onChange={(v) => update(index, { linkLabelEn: v })} /></Field>
            <Field label="الرابط"><Text value={section.linkUrl} dir="ltr" placeholder="/catalog" onChange={(v) => update(index, { linkUrl: v })} /></Field>
            <Field label="رقم/ادعاء (اختياري)" hint="لا يظهر إلا مع رابط مصدر.">
              <Text value={section.statValue} onChange={(v) => update(index, { statValue: v })} />
            </Field>
            <Field label="وصف الرقم (عربي)"><Text value={section.statLabelAr} onChange={(v) => update(index, { statLabelAr: v })} /></Field>
            <Field label="Stat label (English)"><Text value={section.statLabelEn} dir="ltr" onChange={(v) => update(index, { statLabelEn: v })} /></Field>
            <Field label="رابط مصدر الرقم"><Text value={section.statSourceUrl} dir="ltr" placeholder="https://…" onChange={(v) => update(index, { statSourceUrl: v })} /></Field>
          </div>
        </div>
      ))}
      <button
        type="button"
        className="button button-secondary button-small"
        onClick={() =>
          onChange([
            ...sections,
            {
              id: `section-${Date.now()}`,
              type: "text",
              titleAr: "", titleEn: "", bodyAr: "", bodyEn: "",
              imageUrl: "", linkLabelAr: "", linkLabelEn: "", linkUrl: "",
              visible: true, order: sections.length + 1,
              statValue: "", statLabelAr: "", statLabelEn: "", statSourceUrl: ""
            }
          ])
        }
      >
        إضافة قسم
      </button>
    </div>
  );
}
