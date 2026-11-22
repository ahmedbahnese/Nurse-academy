# ملاحظات مصادر Supabase لتنفيذ Nurse Academy

تقرر التنفيذ استخدام عميلين من `@supabase/ssr`: عميل خادم لمكونات Server Components وServer Actions وRoute Handlers، وعميل متصفح عند الحاجة إلى مكونات العميل. توصي وثائق Supabase باستخدام وسيط Next.js لتحديث الجلسة، والتحقق من المستخدم بـ`getClaims()` بدل الوثوق بمحتويات `getSession()` في الخادم. هذا المشروع على Next.js 15، لذلك اسم ملف الوسيط `middleware.ts`.

تؤكد وثائق RLS أن سياسات الصفوف لا تلغي منح PostgreSQL، وأن كل جدول في مخطط مكشوف يحتاج إلى RLS ومنح محدودة وسياسة لكل عملية. كما تنبه إلى أن دور `service_role` يتجاوز RLS ويجب ألا يصل إلى المتصفح. لذلك سيبقى التنفيذ على مفتاح النشر العام وسياسات قاعدة البيانات، ولن يُضاف مسار عريض لتجاوز RLS.

توصي وثائق الترحيلات بتخزين SQL في Git وتشغيل تغييرات قاعدة البيانات عبر ترحيلات مرتبة؛ سجل قاعدة البيانات وملفات المستودع يجب أن يبقيا متوافقين. تم التحقق من أن قاعدة المشروع الحالية فارغة وسجل الترحيلات خالٍ قبل إنشاء الترحيل الأول.

## المراجع

- [1]: https://supabase.com/docs/guides/auth/server-side/creating-a-client "Creating a Supabase client for SSR"
- [2]: https://supabase.com/docs/guides/database/postgres/row-level-security "Row Level Security"
- [3]: https://supabase.com/docs/guides/deployment/database-migrations "Database Migrations"
