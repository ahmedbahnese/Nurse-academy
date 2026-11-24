# Nurse Academy — Platform Audit

**التاريخ:** 2026-11-24
**المستودع:** `ahmedbahnese/Nurse-academy`
**الإصدار المنشور:** `https://nurse-academy-two.vercel.app`
**Supabase:** `nurse-academy` — `ujjdrcmdeefwpvfvytbb` — `ACTIVE_HEALTHY`

## الحالة الفعلية

المشروع يعمل على Next.js 15.5.29 وReact 19.1.1 وTypeScript 5.9.2، ويحتوي على موقع عام ثنائي اللغة، Supabase Auth، حماية server-side، لوحة طالب حقيقية، لوحة إدارة أولية، ولوحة Instructor Dashboard للعرض المقيد بالدورات المسندة.

آخر commit منشور قبل هذا التدقيق هو `c082c8c`. المستودع المحلي متزامن مع `origin/main` ولا توجد تغييرات غير محفوظة عند بدء التدقيق.

## قاعدة البيانات الحالية

المشروع يحتوي فعليًا على 14 جدولًا عامًّا تقريبًا تغطي `profiles`, `user_roles`, `academies`, `academy_memberships`, `courses`, `course_teachers`, `course_academies`, `course_sections`, `course_lessons`, `lesson_resources`, `course_enrollments`, `learning_progress`, `content_access_rules`, و`audit_events`. جميع الجداول التي ظهرت في الفحص مفعّل عليها RLS.

البيانات التشغيلية محدودة جدًا: يوجد ملف مستخدم واحد ودوران، بينما `courses` و`course_teachers` و`academies` وعضويات الأكاديميات بلا بيانات تشغيلية في وقت التدقيق. لذلك لا يجوز عرض إحصائيات مدرسين أو طلاب على أنها أرقام حقيقية عندما لا توجد سجلات.

المigrations المطبقة في Supabase عددها ثمانية، بينما المستودع يحتفظ حاليًا بثلاثة ملفات migration فقط. هذه فجوة في قابلية إعادة الإنتاج يجب توثيقها ومطابقتها قبل أي migration لاحقة، دون حذف أو إعادة تشغيل migrations تاريخية.

## التفويض وRLS

الأدوار الحالية هي `student`, `teacher`, و`admin`. توجد كيانات عضوية أكاديمية وإسناد دورات، لكن لا توجد بعد طبقة Academy Staff Permissions أو أدوار مخصصة مثل Content Manager وStudent Support.

يمكن للمدرس قراءة إسناداته ودوراته عبر RLS. أما `course_enrollments` و`learning_progress` فسياساتهما الحالية تسمح للطالب نفسه أو للمسؤول فقط؛ لذلك لا يمكن تنفيذ تقارير طلاب المدرس بأمان من الواجهة الحالية دون سياسة خادمية وRLS معتمدة. كما أن أقسام ودروس المحتوى مقيّدة حاليًا بالمنشور العام أو المسؤول، ولا توجد صلاحيات تأليف للمدرس.

## الميزات الموجودة والناقصة

الموجود فعليًا: Auth بالبريد، تحديث الجلسة، حماية `/dashboard` و`/admin` و`/dashboard/instructor`، كتالوج الدورات المنشورة، التسجيل والتقدم للطالب، صفحة التعلم، إدارة دورات أولية للمسؤول، وroute manifest.

غير الموجود فعليًا: Course Builder للمدرس، ترتيب بالسحب والإفلات، إدارة فيديو وPDF وصوت، امتحانات وبنك أسئلة وواجبات، تقارير مدرسية، شهادات PDF والتحقق، CMS/Page Builder، Media Manager، WYSIWYG آمن، Notifications، Opportunities، Nurse AI، وتحليلات الزيارات.

لا توجد بنية دفع أو اشتراكات أو أسعار أو عمولات أو تسويات، وهذا صحيح ومتوافق مع Free MVP.

## نطاق التنفيذ الحالي

تم تثبيت هوية Lavender للوحة المدرس باستخدام القيم المعتمدة في الملف الجديد، مع إبقاء تصميم لوحة الطالب والموقع العام كما هو. بعد طلب التنفيذ الشامل، طُبقت migration مستقلة غير مدمرة باسم `20261124101500_platform_modules_and_rls.sql` على Supabase الحالي. أضيفت بنية الامتحانات والواجبات والشهادات والإشعارات والفرص وCMS وMedia وAI Conversations، مع RLS وفهارس وطبقة صلاحيات الأكاديمية، دون بيانات تجريبية أو دفع أو تفعيل مزود AI.

أضيفت واجهات حقيقية للفرص المنشورة فقط (`/opportunities`)، والتحقق العام من الشهادات (`/certificates/verify`)، ورقابة Super Admin (`/admin/platform`). ما يزال Course Builder الكامل، واجهة بنك الأسئلة والتصحيح، رفع الملفات إلى Storage، إصدار PDF/QR الآلي، WYSIWYG، DRM التطبيقي، ومحادثة AI المتصلة بمزود خارجي مراحل لاحقة؛ لا تُعرض كميزات مكتملة لمجرد وجود جداولها.

أضيفت الآن نواة Course Builder فعلية في `/dashboard/instructor/courses/:id`: تعديل بيانات الدورة، حفظ حالتها، إنشاء الأقسام والدروس، وتحديث ترتيب الدروس عبر Server Actions وسياسة RLS جديدة للمدرس المسند. لا يزال السحب والإفلات ورفع الموارد والمحرر الغني وStorage خارج هذه الدفعة.

## المراحل الآمنة التالية

1. اعتماد ومطابقة migrations الموجودة قبل إضافة أي مخطط جديد.
2. تصميم واعتماد حدود Academy Staff Permissions وصلاحيات Course Assignments.
3. إضافة مسار خادمي وRLS لتقارير المدرس فقط بعد مراجعة السياسة واختبار IDOR.
4. بناء Course Builder وContent Management بعد اعتماد الملكية والنشر والموارد.
5. بناء Exams وAssignments وCertificates بمخطط مستقل واختبارات خادمية.
6. بناء CMS وMedia Manager وOpportunities وNurse AI في مراحل منفصلة.

لا يجوز تنفيذ الجداول أو migrations الخاصة بهذه المراحل قبل مراجعة الخطة والموافقة عليها.
