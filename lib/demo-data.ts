export type Locale = "ar" | "en";
export type Localized = { ar: string; en: string };

export type Lesson = {
  title: Localized;
  kind: Localized;
};

export type Course = {
  slug: string;
  title: Localized;
  description: Localized;
  category: Localized;
  level: Localized;
  instructor: Localized;
  instructorSlug: string;
  academy: Localized;
  academySlug: string;
  lessons: Lesson[];
  accent: "blue" | "teal" | "sand";
};

export type Academy = {
  slug: string;
  name: Localized;
  description: Localized;
  focus: Localized;
};

export type Instructor = {
  slug: string;
  name: Localized;
  description: Localized;
  specialty: Localized;
};

export const courses: Course[] = [
  {
    slug: "nursing-assessment-intro",
    title: { ar: "مدخل إلى التقييم التمريضي", en: "An Introduction to Nursing Assessment" },
    description: {
      ar: "مسار توضيحي للتعرّف على بنية المقرر، الملاحظة المنظمة، وطريقة توثيق التعلم.",
      en: "A sample learning path introducing course structure, organized observation, and learning documentation."
    },
    category: { ar: "أساسيات التمريض", en: "Nursing foundations" },
    level: { ar: "تمهيدي", en: "Introductory" },
    instructor: { ar: "مدرّس تمريض تجريبي", en: "Demo nursing instructor" },
    instructorSlug: "demo-instructor-one",
    academy: { ar: "أكاديمية الرعاية — نموذج", en: "Care Academy — sample" },
    academySlug: "care-academy",
    lessons: [
      { title: { ar: "التعرّف على هيكل المقرر", en: "Understanding the course structure" }, kind: { ar: "قراءة قصيرة", en: "Short reading" } },
      { title: { ar: "الملاحظة والتوثيق: نشاط تعليمي", en: "Observation and documentation: learning activity" }, kind: { ar: "نشاط", en: "Activity" } },
      { title: { ar: "مراجعة المفاهيم الأساسية", en: "Reviewing the core concepts" }, kind: { ar: "اختبار تجريبي", en: "Sample quiz" } }
    ],
    accent: "blue"
  },
  {
    slug: "patient-safety-learning",
    title: { ar: "التعلّم حول سلامة المريض", en: "Learning About Patient Safety" },
    description: {
      ar: "مثال على تنظيم محتوى تعليمي عام حول ثقافة السلامة والعمل الجماعي.",
      en: "An example of organizing general learning content about safety culture and teamwork."
    },
    category: { ar: "سلامة وجودة", en: "Safety and quality" },
    level: { ar: "تمهيدي", en: "Introductory" },
    instructor: { ar: "مدرّس تجريبي للسلامة", en: "Demo safety instructor" },
    instructorSlug: "demo-instructor-two",
    academy: { ar: "معهد التعلّم الصحي — نموذج", en: "Health Learning Institute — sample" },
    academySlug: "health-learning-institute",
    lessons: [
      { title: { ar: "مبادئ ثقافة السلامة", en: "Principles of safety culture" }, kind: { ar: "قراءة قصيرة", en: "Short reading" } },
      { title: { ar: "التواصل والعمل الجماعي", en: "Communication and teamwork" }, kind: { ar: "فيديو تجريبي", en: "Sample video" } },
      { title: { ar: "تأمل في موقف تعليمي", en: "Reflecting on a learning scenario" }, kind: { ar: "نشاط", en: "Activity" } }
    ],
    accent: "teal"
  },
  {
    slug: "clinical-communication",
    title: { ar: "التواصل في بيئة الرعاية", en: "Communication in Care Settings" },
    description: {
      ar: "نموذج دورة يوضح تسلسل الوحدات والموارد والتفاعل مع أسئلة المراجعة.",
      en: "A sample course showing a sequence of modules, resources, and review questions."
    },
    category: { ar: "التواصل المهني", en: "Professional communication" },
    level: { ar: "متوسط", en: "Intermediate" },
    instructor: { ar: "مدرّس تمريض تجريبي", en: "Demo nursing instructor" },
    instructorSlug: "demo-instructor-one",
    academy: { ar: "أكاديمية الرعاية — نموذج", en: "Care Academy — sample" },
    academySlug: "care-academy",
    lessons: [
      { title: { ar: "الإنصات والتواصل الواضح", en: "Listening and clear communication" }, kind: { ar: "قراءة قصيرة", en: "Short reading" } },
      { title: { ar: "التواصل ضمن فريق متعدد التخصصات", en: "Communication in a multidisciplinary team" }, kind: { ar: "فيديو تجريبي", en: "Sample video" } },
      { title: { ar: "مراجعة تفاعلية", en: "Interactive review" }, kind: { ar: "اختبار تجريبي", en: "Sample quiz" } }
    ],
    accent: "sand"
  }
];

export const academies: Academy[] = [
  {
    slug: "care-academy",
    name: { ar: "أكاديمية الرعاية — نموذج", en: "Care Academy — sample" },
    description: { ar: "صفحة أكاديمية افتراضية لعرض شكل الملف العام والدورات المرتبطة.", en: "A fictional academy page demonstrating a public profile and linked courses." },
    focus: { ar: "أساسيات التعلّم التمريضي", en: "Nursing learning foundations" }
  },
  {
    slug: "health-learning-institute",
    name: { ar: "معهد التعلّم الصحي — نموذج", en: "Health Learning Institute — sample" },
    description: { ar: "مساحة توضيحية لتنظيم موارد تعليمية حول السلامة والتواصل.", en: "A sample space organizing learning resources about safety and communication." },
    focus: { ar: "السلامة والتواصل المهني", en: "Safety and professional communication" }
  }
];

export const instructors: Instructor[] = [
  {
    slug: "demo-instructor-one",
    name: { ar: "مدرّس تمريض تجريبي", en: "Demo nursing instructor" },
    description: { ar: "ملف توضيحي يبيّن كيف يمكن للمدرس عرض نبذة ودورات مختارة.", en: "A sample profile showing how an instructor could present a bio and selected courses." },
    specialty: { ar: "التعلّم التمريضي", en: "Nursing education" }
  },
  {
    slug: "demo-instructor-two",
    name: { ar: "مدرّس تجريبي للسلامة", en: "Demo safety instructor" },
    description: { ar: "بيانات افتراضية لشرح ظهور ملفات المدرسين ضمن السوق.", en: "Fictional details demonstrating how instructor profiles appear in the marketplace." },
    specialty: { ar: "سلامة وجودة", en: "Safety and quality" }
  }
];

export const demoCategories: Localized[] = [
  { ar: "الكل", en: "All" },
  { ar: "أساسيات التمريض", en: "Nursing foundations" },
  { ar: "سلامة وجودة", en: "Safety and quality" },
  { ar: "التواصل المهني", en: "Professional communication" }
];

export const demoLevels: Localized[] = [
  { ar: "كل المستويات", en: "All levels" },
  { ar: "تمهيدي", en: "Introductory" },
  { ar: "متوسط", en: "Intermediate" }
];

export function getCourse(slug: string) {
  return courses.find((course) => course.slug === slug);
}

export function getAcademy(slug: string) {
  return academies.find((academy) => academy.slug === slug);
}

export function getInstructor(slug: string) {
  return instructors.find((instructor) => instructor.slug === slug);
}
