// Điều kiện dùng các tính năng chỉ dành cho một nhóm sinh viên.
// KHÔNG hiển thị lý do lên giao diện: người không đủ điều kiện chỉ đơn giản là không thấy tính năng.

import { prisma } from "@/lib/prisma";

export interface FeatureFlags {
  /** Đồ án chuyên ngành: hệ thống project-cse chỉ dành cho sinh viên Khoa KH&KT Máy tính */
  thesis: boolean;
}

const NO_FEATURES: FeatureFlags = { thesis: false };

function fold(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase();
}

/**
 * Sinh viên Khoa Khoa học và Kỹ thuật Máy tính?
 * Ưu tiên: tên khoa trong CTĐT → mã CTĐT (`_MT_`) → mã lớp (`MT...`). Không có dữ liệu → không.
 */
export function isCseStudent(input: {
  tenkhoa?: string | null;
  mactdt?: string | null;
  malop?: string | null;
}): boolean {
  const tenkhoa = input.tenkhoa?.trim();
  if (tenkhoa) return fold(tenkhoa).includes("khoa hoc va ky thuat may tinh");
  const mactdt = input.mactdt?.trim();
  if (mactdt) return /(^|_)MT(_|$)/i.test(mactdt);
  const malop = input.malop?.trim();
  if (malop) return /^MT\d/i.test(malop);
  return false;
}

function parse(raw: string | null | undefined): Record<string, unknown> {
  if (!raw) return {};
  try {
    const v = JSON.parse(raw);
    return v && typeof v === "object" ? (v as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const str = (v: unknown) => (typeof v === "string" ? v : null);

/** Cờ tính năng của người dùng, suy ra từ dữ liệu myBK đã lưu (không gọi dịch vụ ngoài) */
export async function getFeatureFlags(userId: string): Promise<FeatureFlags> {
  const acc = await prisma.myBkAccount
    .findUnique({
      where: { userId },
      select: { curriculumInfoJson: true, studentInfoJson: true },
    })
    .catch(() => null);
  if (!acc) return NO_FEATURES;
  const cur = parse(acc.curriculumInfoJson);
  const info = parse(acc.studentInfoJson);
  return {
    thesis: isCseStudent({
      tenkhoa: str(cur.tenkhoa),
      mactdt: str(cur.mactdt),
      malop: str(cur.malop) ?? str(info.malop),
    }),
  };
}

export async function canUseThesis(userId: string): Promise<boolean> {
  return (await getFeatureFlags(userId)).thesis;
}
