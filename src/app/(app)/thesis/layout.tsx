import { notFound } from "next/navigation";
import { getSessionUserId } from "@/lib/google-auth";
import { canUseThesis } from "@/lib/features/eligibility";

/** Đồ án chỉ dành cho sinh viên Khoa KH&KT Máy tính; người khác thấy trang 404 như thể không tồn tại */
export default async function ThesisLayout({ children }: { children: React.ReactNode }) {
  const userId = await getSessionUserId();
  if (!userId || !(await canUseThesis(userId))) notFound();
  return children;
}
