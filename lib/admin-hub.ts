/**
 * Batch 26 — admin control hub inventory.
 *
 * Every entry points at a route that exists in app/ (verified against the
 * page tree when this file was written; tests/admin-hub.test.ts re-checks
 * each href against the filesystem so a renamed route fails CI instead of
 * becoming a dead link). Nothing here invents a control: areas with no
 * backing feature (e.g. notification templates — there is no templates
 * table or editor in the repo) are deliberately absent, and the
 * announcement bar is edited inside Website CMS (site_settings), which is
 * where its card points.
 */

export type AdminHubGroupId = "content" | "people" | "operations" | "preview";

export type AdminHubItem = {
  href: string;
  group: AdminHubGroupId;
  titleAr: string;
  titleEn: string;
  descAr: string;
  descEn: string;
  /** Extra search terms (Arabic + English) beyond title/description. */
  keywords: string;
  /** Key into the server-loaded real counts map, when a count exists. */
  countKey?: string;
  countLabelAr?: string;
  countLabelEn?: string;
};

export const ADMIN_HUB_GROUPS: { id: AdminHubGroupId; titleAr: string; titleEn: string }[] = [
  { id: "content", titleAr: "المحتوى والموقع", titleEn: "Content & website" },
  { id: "people", titleAr: "المستخدمون والتعليم", titleEn: "Users & learning" },
  { id: "operations", titleAr: "التشغيل والرسائل", titleEn: "Operations & messages" },
  { id: "preview", titleAr: "المعاينة بالأدوار والحساب", titleEn: "Role preview & account" }
];

export const ADMIN_HUB_ITEMS: AdminHubItem[] = [
  {
    href: "/admin/website-cms", group: "content",
    titleAr: "إدارة محتوى الموقع (Website CMS)", titleEn: "Website CMS",
    descAr: "الهوية والشعار والصفحة الرئيسية وشريط الإعلانات وألوان الموقع وSEO — مسودة ثم نشر.",
    descEn: "Identity, logo, homepage, announcement bar, site colours and SEO — draft, then publish.",
    keywords: "cms إعلان إعلانات announcement شريط هوية شعار ألوان seo رئيسية settings إعدادات الموقع"
  },
  {
    href: "/admin/website-cms/preview", group: "content",
    titleAr: "معاينة مسودة الموقع", titleEn: "Website draft preview",
    descAr: "راجع مسودة Website CMS قبل نشرها على الزوار.",
    descEn: "Review the Website CMS draft before publishing it to visitors.",
    keywords: "preview معاينة مسودة draft"
  },
  {
    href: "/admin/cms", group: "content",
    titleAr: "صفحات CMS", titleEn: "CMS pages",
    descAr: "الصفحات النصية المنشورة على الموقع وتحريرها.",
    descEn: "Published text pages on the site and their editor.",
    keywords: "pages صفحات نصية cms_pages",
    countKey: "cmsPages", countLabelAr: "صفحة", countLabelEn: "pages"
  },
  {
    href: "/admin/cms/new", group: "content",
    titleAr: "صفحة CMS جديدة", titleEn: "New CMS page",
    descAr: "إنشاء صفحة نصية جديدة للموقع.",
    descEn: "Create a new text page for the site.",
    keywords: "new page صفحة جديدة إنشاء"
  },
  {
    href: "/admin/media", group: "content",
    titleAr: "مدير الوسائط", titleEn: "Media manager",
    descAr: "الصور والملفات المرفوعة للموقع وإدارتها.",
    descEn: "Uploaded site images and files and their management.",
    keywords: "media صور ملفات وسائط upload رفع",
    countKey: "mediaAssets", countLabelAr: "ملف وسائط", countLabelEn: "media files"
  },
  {
    href: "/admin/media-migration", group: "operations",
    titleAr: "نقل الوسائط إلى B2", titleEn: "Media migration to B2",
    descAr: "نسخ ملفات الدورات من Supabase إلى B2 على دفعات قابلة للاستكمال والتحقق بالعدد والحجم.",
    descEn: "Copy course files from Supabase to B2 in resumable batches, verified by count and size.",
    keywords: "b2 backblaze migration نقل وسائط تخزين storage نسخ"
  },
  {
    href: "/admin/opportunities", group: "content",
    titleAr: "إدارة الفرص", titleEn: "Manage opportunities",
    descAr: "فرص العمل والتدريب المنشورة للطلاب.",
    descEn: "Job and training opportunities published for students.",
    keywords: "opportunities فرص عمل تدريب وظائف",
    countKey: "opportunities", countLabelAr: "فرصة", countLabelEn: "opportunities"
  },
  {
    href: "/admin", group: "people",
    titleAr: "المستخدمون والأدوار والدورات", titleEn: "Users, roles & courses",
    descAr: "كل الحسابات وأدوارها (طالب/مدرس)، وإنشاء الدورات وإسناد المدرسين وحذفها.",
    descEn: "All accounts and roles (student/teacher), course creation, teacher assignment and deletion.",
    keywords: "users roles courses مستخدمون أدوار دورات مدرسون طلاب حسابات",
    countKey: "users", countLabelAr: "مستخدم", countLabelEn: "users"
  },
  {
    href: "/admin/quick-course", group: "people",
    titleAr: "إنشاء كورس سريع", titleEn: "Quick course",
    descAr: "الصق قائمة مواضيع لإنشاء هيكل دورة بسرعة.",
    descEn: "Paste a topic list to scaffold a course quickly.",
    keywords: "quick course كورس سريع مواضيع إنشاء دورة"
  },
  {
    href: "/dashboard/academy-manager", group: "people",
    titleAr: "إدارة الأكاديميات", titleEn: "Academy management",
    descAr: "الأكاديميات ودوراتها وتسجيلاتها وفريقها والعناصر المعلّقة.",
    descEn: "Academies with their courses, enrollments, staff and pending items.",
    keywords: "academies أكاديميات مدير فريق تسجيلات",
    countKey: "academies", countLabelAr: "أكاديمية", countLabelEn: "academies"
  },
  {
    href: "/academies", group: "people",
    titleAr: "دليل الأكاديميات العام", titleEn: "Public academy directory",
    descAr: "ما يراه الزوار من الأكاديميات المنشورة.",
    descEn: "What visitors see of the published academies.",
    keywords: "academies directory دليل عام زوار"
  },
  {
    href: "/catalog", group: "people",
    titleAr: "كتالوج الدورات العام", titleEn: "Public course catalog",
    descAr: "الدورات المنشورة كما تظهر للزوار والطلاب.",
    descEn: "Published courses as visitors and students see them.",
    keywords: "catalog courses كتالوج دورات منشورة",
    countKey: "publishedCourses", countLabelAr: "دورة منشورة", countLabelEn: "published courses"
  },
  {
    href: "/instructors", group: "people",
    titleAr: "دليل المدرسين العام", titleEn: "Public instructor directory",
    descAr: "المدرسون الظاهرون للزوار في الموقع.",
    descEn: "Instructors shown to site visitors.",
    keywords: "instructors teachers مدرسون دليل"
  },
  {
    href: "/certificates/verify", group: "people",
    titleAr: "التحقق من شهادة", titleEn: "Verify a certificate",
    descAr: "التحقق العلني من صحة شهادة برقمها.",
    descEn: "Public verification of a certificate by its number.",
    keywords: "certificates شهادات تحقق verify",
    countKey: "certificates", countLabelAr: "شهادة صادرة", countLabelEn: "certificates issued"
  },
  {
    href: "/admin/platform", group: "operations",
    titleAr: "رقابة المنصة ووحداتها", titleEn: "Platform oversight & modules",
    descAr: "تشغيل/إيقاف وحدات المنصة، إحصائيات حقيقية، وسجل التدقيق.",
    descEn: "Platform module on/off toggles, real statistics, and the audit log.",
    keywords: "platform modules toggles audit وحدات تشغيل إيقاف رقابة تدقيق إحصائيات",
    countKey: "enabledModules", countLabelAr: "وحدة مفعّلة", countLabelEn: "modules enabled"
  },
  {
    href: "/admin/contact-messages", group: "operations",
    titleAr: "رسائل التواصل الواردة", titleEn: "Incoming contact messages",
    descAr: "رسائل نموذج «تواصل معنا»: قراءتها وأرشفتها والرد بالبريد.",
    descEn: "Messages from the contact form: read, archive, and reply by email.",
    keywords: "contact messages inbox تواصل رسائل واردة بريد",
    countKey: "newContactMessages", countLabelAr: "رسالة جديدة", countLabelEn: "new messages"
  },
  {
    href: "/dashboard/messages", group: "operations",
    titleAr: "الرسائل الداخلية", titleEn: "Internal messages",
    descAr: "محادثات حسابك مع الطلاب والمدرسين.",
    descEn: "Your account conversations with students and instructors.",
    keywords: "messages inbox محادثات رسائل داخلية"
  },
  {
    href: "/dashboard/notifications", group: "operations",
    titleAr: "إشعاراتي", titleEn: "My notifications",
    descAr: "إشعارات حسابك الحالية كما تصل للمستخدمين.",
    descEn: "Your account notifications, as users receive them.",
    keywords: "notifications إشعارات تنبيهات"
  },
  {
    href: "/dashboard/support", group: "operations",
    titleAr: "صفحة الدعم", titleEn: "Support page",
    descAr: "مساعدة الحساب والمنصة كما يراها المستخدمون.",
    descEn: "Account and platform help as users see it.",
    keywords: "support help دعم مساعدة"
  },
  {
    href: "/nurse-ai", group: "operations",
    titleAr: "Nurse AI", titleEn: "Nurse AI",
    descAr: "مساعد Nurse AI كما يفتح للمستخدمين.",
    descEn: "The Nurse AI assistant as it opens for users.",
    keywords: "ai nurse مساعد ذكاء اصطناعي"
  },
  {
    href: "/admin/preview/student", group: "preview",
    titleAr: "عرض المنصة كطالب", titleEn: "View as student",
    descAr: "لوحة الطالب الحقيقية ببيانات حقيقية، بعرض مقيّد بدور الطالب.",
    descEn: "The real student dashboard with real data, narrowed to the student role.",
    keywords: "preview student معاينة طالب دور"
  },
  {
    href: "/admin/preview/academy-manager", group: "preview",
    titleAr: "عرض المنصة كمدير أكاديمية", titleEn: "View as academy manager",
    descAr: "لوحة مدير الأكاديمية الحقيقية بعرض مقيّد بالدور.",
    descEn: "The real academy-manager dashboard, narrowed to that role.",
    keywords: "preview manager معاينة مدير أكاديمية دور"
  },
  {
    href: "/admin/preview/academy-instructor", group: "preview",
    titleAr: "عرض المنصة كمدرس أكاديمية", titleEn: "View as academy instructor",
    descAr: "لوحة مدرس الأكاديمية الحقيقية بعرض مقيّد بالدور.",
    descEn: "The real academy-instructor dashboard, narrowed to that role.",
    keywords: "preview instructor معاينة مدرس أكاديمية دور"
  },
  {
    href: "/admin/preview/independent-instructor", group: "preview",
    titleAr: "عرض المنصة كمدرس مستقل", titleEn: "View as independent instructor",
    descAr: "لوحة المدرس المستقل الحقيقية بعرض مقيّد بالدور.",
    descEn: "The real independent-instructor dashboard, narrowed to that role.",
    keywords: "preview instructor معاينة مدرس مستقل دور"
  },
  {
    href: "/account/settings", group: "preview",
    titleAr: "إعدادات حسابي", titleEn: "My account settings",
    descAr: "الاسم والصورة واللغة والمظهر وكلمة المرور وشهاداتك.",
    descEn: "Name, photo, language, appearance, password and your certificates.",
    keywords: "account settings حساب إعدادات كلمة مرور لغة مظهر"
  }
];

/** Case-insensitive substring filter over titles, descriptions, href and keywords. */
export function filterAdminHubItems(items: AdminHubItem[], query: string): AdminHubItem[] {
  const needle = query.trim().toLocaleLowerCase("ar");
  if (!needle) return items;
  return items.filter((item) =>
    `${item.titleAr} ${item.titleEn} ${item.descAr} ${item.descEn} ${item.href} ${item.keywords}`
      .toLocaleLowerCase("ar")
      .includes(needle)
  );
}
