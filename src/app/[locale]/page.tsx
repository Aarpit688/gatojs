import { redirect } from "@/i18n/routing";
import { homePath } from "@/shared/lib/app/home-path";

interface LocaleHomePageProps {
  params: Promise<{ locale: string }>;
}

export default async function LocaleHomePage({ params }: LocaleHomePageProps) {
  const { locale } = await params;
  redirect({ href: homePath(), locale });
}
