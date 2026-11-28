import { NotFoundView } from "@/components/layout/not-found-view";

/** Trang trong workspace gọi notFound() (vd bản ghi không tồn tại): giữ nguyên header và dock */
export default function AppNotFound() {
  return <NotFoundView compact />;
}
