import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { AppDetail } from "@/components/connections/app-detail";
import { findApp } from "@/lib/connections/catalog";
import { canUseThesis } from "@/lib/features/eligibility";
import { getSessionUserId } from "@/lib/google-auth";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const app = findApp((await params).slug);
  return { title: app ? `${app.name} · Kết nối` : "Kết nối" };
}

export default async function ConnectionAppPage({ params }: Props) {
  const { slug } = await params;
  const app = findApp(slug);
  if (!app) notFound();
  // Ứng dụng gắn với tính năng riêng (vd Đồ án): người không đủ điều kiện thấy 404 như thể không tồn tại
  if (app.feature === "thesis") {
    const userId = await getSessionUserId();
    if (!userId || !(await canUseThesis(userId))) notFound();
  }
  return <AppDetail slug={app.slug} />;
}
