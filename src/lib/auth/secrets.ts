// Đọc bí mật từ biến môi trường. Không phụ thuộc Next.js để script dùng lại được.

/** Chuỗi mặc định công khai (có trong .env.example): chỉ chấp nhận khi phát triển */
export const PUBLIC_DEV_SECRET = "mt-workspace-local-secret-key-2026";

const warned = new Set<string>();

/**
 * Ở production, thiếu biến hoặc dùng chuỗi mặc định công khai thì báo lỗi ngay;
 * khi phát triển thì dùng `devFallback` và cảnh báo một lần.
 */
export function readSecret(name: string, devFallback: string): string {
  const value = process.env[name];
  const weak = !value || value === PUBLIC_DEV_SECRET;
  if (!weak) return value!;
  if (process.env.NODE_ENV === "production") {
    throw new Error(
      `Thiếu biến môi trường ${name} (hoặc đang dùng giá trị mặc định công khai). Tạo giá trị ngẫu nhiên bằng: openssl rand -base64 32`
    );
  }
  if (!warned.has(name)) {
    warned.add(name);
    console.warn(
      `[security] ${name} chưa được đặt riêng, đang dùng giá trị phát triển. Không dùng cấu hình này khi triển khai.`
    );
  }
  return value || devFallback;
}

/** Có giá trị riêng (không rỗng, không phải chuỗi mặc định công khai) hay không */
export function hasStrongSecret(name: string): boolean {
  const value = process.env[name];
  return Boolean(value) && value !== PUBLIC_DEV_SECRET;
}
