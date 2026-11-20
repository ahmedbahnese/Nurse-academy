"use client";

import { useLanguage } from "@/components/language-provider";
import type { Localized } from "@/lib/demo-data";

export function CourseCardLabels({
  title,
  description,
  category,
  level,
  instructor,
  academy,
  action
}: {
  title?: Localized;
  description?: Localized;
  category?: Localized;
  level?: Localized;
  instructor?: Localized;
  academy?: Localized;
  action?: boolean;
}) {
  const { locale } = useLanguage();
  if (action) return <>{locale === "ar" ? "التفاصيل ←" : "Details →"}</>;
  if (title) return <>{title[locale]}</>;
  if (description) return <>{description[locale]}</>;
  if (category) return <>{category[locale]}</>;
  if (level) return <>{locale === "ar" ? `المستوى: ${level.ar}` : `Level: ${level.en}`}</>;
  if (instructor) return <>{locale === "ar" ? `المدرس: ${instructor.ar}` : `Instructor: ${instructor.en}`}</>;
  if (academy) return <>{locale === "ar" ? `الأكاديمية: ${academy.ar}` : `Academy: ${academy.en}`}</>;
  return null;
}
