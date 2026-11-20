# مخطط بيانات مبدئي — Nurse Academy Marketplace

**النوع:** تصور تخطيطي فقط. ليس migration ولا موافقة على إنشاء/تعديل Supabase.  
**المبدأ:** إعادة استخدام/توسعة كيانات LMS الحالية حيث تصلح، مع إضافة حدود tenant والعضوية والملكية والاستحقاق والمالية. تُحسم التفاصيل بعد اعتماد الخطة ومراجعة المخطط الحالي بندًا بندًا.

## حدود المجال

1. **هوية المنصة:** Supabase Auth `auth.users` مع `profiles`؛ الأدوار العامة الحساسة تُسند خادميًا فقط.
2. **المدرس والأكاديمية:** `instructor_profiles` و`academies`، وعضويات متعددة بين المستخدم والأكاديمية عبر `academy_memberships`; دعوات عبر `academy_invitations`; أدوار قابلة للتخصيص داخل كل أكاديمية عبر `academy_roles` و`academy_role_permissions`. تُفصل بيانات اعتماد المدرس الخاصة عن حالة التوثيق العامة.
3. **المحتوى:** توسعة `courses`, `sections`, `lessons`, `lesson_resources`, `exams` وما يتصل بها. يبقى إسناد التدريس منفصلًا عن الملكية: `course_teachers` يحدد من يمكنه أداء المهام على المقرر؛ علاقة `content_ownership` أوضح في تحديد مالك المحتوى. ويجب حفظ جهة النشر والمستفيد المالي منفصلين عن المالك.
4. **الظهور العام:** `portfolio_items` يمكن أن تشير إلى أصل عام آمن أو تحتوي ملخصًا/رابطًا عامًا؛ موافقة الظهور للملفات/الأعضاء صريحة. `course_reviews` لا تُعرض إلا من سجلات فعلية وفق سياسة اعتمادها.
5. **البيع:** `catalog_products` يعرّف وحدات البيع؛ ربط المنتج بنطاقات وصول متعددة (دورة/برنامج/ورشة/قسم/درس) يكون بعلاقات واضحة. أسعار/نسخ خطط الاشتراك منفصلة عن المحتوى.
6. **الاستحقاق:** الطلبات والاشتراكات تُصدر grants مستقلة. الوصول إلى مقرر متاح إذا وُجد مصدر استحقاق واحد صالح على الأقل. يجب أن يكون مصدر المنح قابلًا للتتبع بعلاقة FK صريحة، لا باستخدام `source_id` polymorphic غير موثق وحده.
7. **المالية:** دفتر مالي غير قابل للتعديل بعد الترحيل، سياسة عمولة ذات نسخ، تخصيص دخل للمستفيدين، تسوية يدوية موثقة، واستردادات/اعتراضات كقيود عكسية أو أحداث مالية مستقلة.
8. **التدقيق:** `audit_logs`/أحداث المجال تنشأ من خادم موثوق ولا تسمح الواجهة بتزوير `actor_id` أو تغييرات الأدوار/الأموال.

## مخطط ERD مفاهيمي (Mermaid)

```mermaid
erDiagram
  AUTH_USERS ||--|| PROFILES : has
  PROFILES ||--o| INSTRUCTOR_PROFILES : may_be
  PROFILES ||--o{ ACADEMY_MEMBERSHIPS : joins
  ACADEMIES ||--o{ ACADEMY_MEMBERSHIPS : contains
  ACADEMIES ||--o{ ACADEMY_INVITATIONS : sends
  ACADEMY_ROLES ||--o{ ACADEMY_MEMBERSHIPS : scopes
  ACADEMIES ||--o{ ACADEMY_ROLES : defines
  ACADEMY_ROLES ||--o{ ACADEMY_ROLE_PERMISSIONS : grants

  PROFILES ||--o{ COURSE_OWNERSHIP : owns_personally
  ACADEMIES ||--o{ COURSE_OWNERSHIP : owns_as_org
  COURSES ||--o{ COURSE_OWNERSHIP : has_owner
  COURSES ||--o{ COURSE_TEACHERS : assigns
  PROFILES ||--o{ COURSE_TEACHERS : teaches
  ACADEMIES ||--o{ COURSES : publishes
  COURSES ||--o{ SECTIONS : contains
  SECTIONS ||--o{ LESSONS : contains
  LESSONS ||--o{ LESSON_RESOURCES : includes
  LESSONS ||--o{ EXAMS : assesses

  PROFILES ||--o{ PORTFOLIO_ITEMS : curates
  ACADEMIES ||--o{ PORTFOLIO_ITEMS : curates
  COURSES ||--o{ PORTFOLIO_ITEMS : may_reference
  CATALOG_PRODUCTS ||--o{ PRODUCT_ACCESS_SCOPES : grants_scope
  COURSES ||--o{ PRODUCT_ACCESS_SCOPES : scope_course
  SECTIONS ||--o{ PRODUCT_ACCESS_SCOPES : scope_section
  LESSONS ||--o{ PRODUCT_ACCESS_SCOPES : scope_lesson
  CATALOG_PRODUCTS ||--o{ PRODUCT_PRICE_VERSIONS : priced_as
  SUBSCRIPTION_PLANS ||--o{ SUBSCRIPTION_PLAN_ITEMS : includes
  CATALOG_PRODUCTS ||--o{ SUBSCRIPTION_PLAN_ITEMS : plan_product

  PROFILES ||--o{ ORDERS : places
  ORDERS ||--|{ ORDER_ITEMS : contains
  ORDER_ITEMS ||--o{ PAYMENTS : paid_by
  ORDER_ITEMS ||--o{ ENTITLEMENT_GRANTS : grants
  SUBSCRIPTIONS ||--o{ SUBSCRIPTION_ENTITLEMENTS : grants
  SUBSCRIPTION_ENTITLEMENTS ||--o{ ENTITLEMENT_GRANTS : materializes
  CATALOG_PRODUCTS ||--o{ ENTITLEMENT_GRANTS : authorizes
  PROFILES ||--o{ ENTITLEMENT_GRANTS : holder

  ORDERS ||--o{ FINANCIAL_EVENTS : records
  COMMISSION_POLICY_VERSIONS ||--o{ FINANCIAL_EVENTS : snapshots
  FINANCIAL_EVENTS ||--|{ LEDGER_ENTRIES : posts
  BENEFICIARIES ||--o{ LEDGER_ENTRIES : credited_debited
  SETTLEMENTS ||--|{ SETTLEMENT_ITEMS : groups
  LEDGER_ENTRIES ||--o{ SETTLEMENT_ITEMS : reconciles
  PROFILES ||--o{ AUDIT_EVENTS : acts
  ACADEMIES ||--o{ AUDIT_EVENTS : scoped_event
```

> العلاقة `COURSE_OWNERSHIP` مقصودة لدعم مالك شخصي أو أكاديمية. يلزم في التنفيذ تصميم FKّات سليمة (مثلاً أعمدة FK منفصلة مع CHECK يفرض مالكًا واحدًا لكل سجل ملكية)، لا `owner_type/owner_id` دون سلامة مرجعية. وبالمثل، لا تستخدم polymorphic `beneficiary_id` دون علاقات صريحة أو تحقق مرجعي مناسب.

## كيانات مرشحة وحقول وظيفية

| الكيان | مسؤولية/روابط رئيسية | ملاحظات سلامة |
|---|---|---|
| `academies` | slug، الاسم/الوصف/الهوية، إعدادات الظهور، حالة النشر/التعليق | صفحة الأكاديمية لا تكشف إلا البيانات العامة المصرح بها. |
| `academy_memberships` | `academy_id`, `user_id`, role/status, invited/accepted/removed timestamps | عضو في عدة أكاديميات؛ الإلغاء لا يحذف التاريخ أو أثره. |
| `academy_invitations` | الأكاديمية، البريد/المستخدم المدعو، الدور المقترح، token hash، صلاحية/حالة | التوكن غير قابل للتخمين، ويُخزن hash فقط؛ قبول/رفض خادمي. |
| `instructor_profiles` | bio/specialty/experience/credentials display preferences | إدعاءات المدرس الذاتية لا تُساوى بالتوثيق. |
| `credential_verifications` | نوع الإثبات، حالة المراجعة، مراجع، أوقات وسبب القرار، مسار خاص | ملفات الإثبات private، ولا تُخزن في portfolio العام. |
| `academy_roles` + `academy_role_permissions` | أدوار مخصصة وصلاحيات ضمن أكاديمية واحدة | لا تسمح بتسمية دور يرفع المستخدم لمنصة admin؛ enforce على الخادم وRLS. |
| `course_ownership` | المقرر + مالك instructor أو academy | فصل الملكية عن النشر والتدريس والمستفيد المالي. تاريخ الملكية محفوظ. |
| `course_teachers` | المقرر/المدرس والصلاحيات لكل مهمة | أكثر من مدرس؛ تضييق الصلاحية لا يعتمد على مجرد إسناد عام. |
| `content_publication_events` | المحتوى/الحالة القديمة والجديدة/الفاعل/السبب/التوقيت | direct publish مسموح للفاعل المخول؛ الإيقاف الإداري منفصل وقابل للتدقيق. |
| `portfolio_items` | مالك شخصي أو أكاديمية، النوع، النصوص، الترتيب، featured, visibility | تحقق المالك/الحق قبل العرض؛ منع الملفات الخاصة وبيانات الطلبة. |
| `catalog_products` + `product_access_scopes` | منتج قابل للبيع ونطاق أو أكثر من المحتوى | تمييز منتج البيع عن الوحدة التعليمية؛ يدعم bundle دون تكرار محتوى. |
| `product_price_versions` | منتج/عملة/مبلغ/نافذة، من أنشأها، نسخة | لا توجد أسعار متداخلة ملتبسة؛ الطلب يحتفظ بلقطة السعر والعملة والخصم. |
| `subscription_plans`/`subscription_plan_items` | خطة ومدة دورية/ثابتة والمحتوى المشمول | السعر والمدة والتجديد/الإلغاء قواعد غير محسومة وتحتاج قرارًا. |
| `orders`/`order_items`/`payments` | نية الشراء والمنتجات والسعر المعتمد ومعرف مزود الدفع | سجل غير قابل للتعديل خارج انتقالات خادمية، idempotency لكل مزود. |
| `subscriptions`/`subscription_entitlements` | دورة حياة الاشتراك وما يشمله | إلغاء مصدر لا يلغي استحقاقًا آخر مستقلًا. |
| `entitlement_grants` | الطالب، المنتج/النطاق، مصدر واضح، starts/expires/status | يجوز تكرار استحقاق المنتج مع مصادر مختلفة؛ فحص وصول منطقي: وجود grant فعال واحد أو أكثر. |
| `commission_policy_versions` | قواعد عمولة قابلة للتهيئة ونسخ مؤرخة | لا توجد نسبة أو معادلة نهائية مفترضة؛ كل عملية تحفظ النسخة المطبقة. |
| `financial_events`/`ledger_entries` | رسوم/خصومات/عمولة/مستحق/استرداد/تسوية | قيود مزدوجة متوازنة، append-only بعد الترحيل؛ التصحيح بقيد عكسي. |
| `settlements`/`settlement_items` | تسوية يدوية ومطابقة مستحقات | آلية التحويل والدورية غير محددتين؛ التسوية لا تمحو المستحق الأصلي. |
| `audit_events` | العضوية/الصلاحيات/الملكية/النشر/الأموال/الإدارة | كتابة من backend/DB trusted فقط، دون مفاتيح أو بيانات حساسة. |
| `course_reviews` | تقييم مرتبط بطالب/منتج/استحقاق صالح | لا يظهر إلا تقييم حقيقي وفق قواعد أهلية معتمدة؛ الإحصاءات مشتقة من البيانات. |

## تغييرات جوهرية على المخطط الأولي

- `app_role` الأصلي (`admin`,`teacher`,`student`) لا يكفي بمفرده؛ تفصل أدوار المنصة عن `academy_memberships` وعن صلاحيات إسناد الدورة.
- `course_teachers` الحالي يمكن توسيعه ليكون تعدد إسناد، لكنه يحتاج صلاحيات مهمة دقيقة وحالة الإسناد وسجل تغيير؛ لا يساوي ملكية المحتوى.
- `teacher_profiles` لا يغطي مؤهلات خاصة موثقة أو صفحة عامة كاملة أو عدة عضويات أكاديمية.
- لا توجد كيانات أكاديمية أو دعوات أو Portfolio أو إصدارات سياسات نشر.
- `enrollments` الحالي بقيد فريد طالب/دورة لا يمثل تعدد مصادر الاستحقاق أو منتجات القسم/الدرس أو اشتراك منصة/أكاديمية؛ يجب فصل **علاقة الطالب بالمقرر/متابعة التعلم** عن **منح الوصول**.
- `course_pricing` وحده لا يدعم البرامج والورش أو الخطط التي تشمل عدة منتجات أو لقطة السعر وقت الطلب.
- `payments` لا يكفي لدفتر عمولة/مستحقات/تسويات. يضاف نموذج مالي append-only مع idempotency ومعالجة رد الأموال.
- `audit_logs` الحالي لا يضمن تسجيل الأحداث تلقائيًا أو عدم تزويرها، ولا يحفظ أحداث ملكية ونشر متعددة الأنواع بصورة قابلة للتدقيق.

## قرارات تصميم يجب اعتمادها قبل تحويل التصور إلى migrations

- ما أنواع المحتوى التي ستكون منتجات قابلة للبيع في الإصدار الأول؟ دورة فقط أم درس/قسم/برنامج/ورشة أيضًا؟
- هل لكل دورة مالك واحد أساسي أم يمكن أن توجد ملكية مشتركة؟ كيف تُحدد الجهة الناشرة والمستفيد المالي؟
- ما عملية توثيق المدرس/الأكاديمية (من يراجع، ما نوع الأدلة، وهل التوثيق إلزامي للنشر أو للصفحة فقط)؟
- هل الاستحقاق يُحسب عند الطلب، أم يُخزن كمنح مشتقة؛ وكيف تُعالج إلغاء/تغيير خطة/استرداد؟
- ما الحد الأدنى لسجل مالي مزدوج والاحتفاظ والعملة والمنطقة القانونية؟
- كيف تُحمى صفحة الأكاديمية عند تعليقها دون حذف سجل الطلاب ومبيعاتها؟

**لم يُنفذ أي من هذه الكيانات أو تغييرات المخطط.**
