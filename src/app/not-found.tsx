import type { Metadata } from "next";
import { NotFoundView } from "@/components/layout/not-found-view";

export const metadata: Metadata = { title: "Không tìm thấy trang" };

/** Mọi đường dẫn không khớp trang nào (không có khung app) */
export default function NotFound() {
  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <NotFoundView />
    </div>
  );
}
