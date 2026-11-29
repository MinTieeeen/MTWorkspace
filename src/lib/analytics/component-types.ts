// Danh mục loại cột điểm thành phần (LOV), lưu trong DB; tự tạo giá trị mặc định khi bảng trống.

import { prisma } from "@/lib/prisma";

export const DEFAULT_COMPONENT_TYPES = [
  "Kiểm tra giữa kỳ",
  "Thi",
  "Bài tập",
  "Bài tập lớn",
  "Thí nghiệm/Thực tập xưởng",
  "Đồ án",
  "Đồ án TN/Luận văn TN/Luận án TN",
];

export async function listComponentTypes(): Promise<string[]> {
  const count = await prisma.gradeComponentType.count();
  if (count === 0) {
    await prisma.gradeComponentType.createMany({
      data: DEFAULT_COMPONENT_TYPES.map((label, i) => ({ label, sortOrder: i })),
      skipDuplicates: true,
    });
  }
  const rows = await prisma.gradeComponentType.findMany({ where: { active: true }, orderBy: { sortOrder: "asc" } });
  return rows.map((r) => r.label);
}
