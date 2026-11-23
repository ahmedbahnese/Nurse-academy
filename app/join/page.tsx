import type { Metadata } from "next";
import { PageHero } from "@/components/page-hero";
import { JoinOptions } from "@/components/join-options";
import { createSeoMetadata } from "@/lib/seo";

export const metadata: Metadata = createSeoMetadata({
  title: "مسار الانضمام للمدرسين والأكاديميات",
  description: "تعرف على معاينات مسارات المدرسين والأكاديميات في Nurse Academy. هذه الواجهات استكشافية ولا تنشئ عضوية أو ملفًا فعليًا.",
  path: "/join",
  keywords: ["الانضمام إلى سوق التعليم", "مدرسو التمريض", "معاينة أكاديمية"],
  index: false,
  follow: true
});

export default function JoinPage() {
  return (
    <>
      <PageHero
        title={{ ar: "للمدرسين والأكاديميات", en: "For instructors and academies" }}
        description={{
          ar: "استكشف شكل خطوات الانضمام المقترحة. هذه النماذج لا تنشئ حسابات أو عضويات فعلية.",
          en: "Preview the proposed joining experience. These forms do not create real accounts or memberships."
        }}
      />
      <JoinOptions />
    </>
  );
}
