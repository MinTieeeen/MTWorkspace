// Mã hóa lại mật khẩu SSO myBK đã lưu sang định dạng v2 (khóa CREDENTIAL_KEY).
// Chạy tay, chạy lại nhiều lần vẫn an toàn (bỏ qua dòng đã là v2). Không in bất kỳ giá trị bí mật nào.
//
//   node --env-file=.env scripts/reencrypt-credentials.mjs --dry-run   # chỉ đếm
//   node --env-file=.env scripts/reencrypt-credentials.mjs             # ghi thật
//
// Định dạng phải khớp src/lib/auth/credential-crypto.ts:
//   v2.<iv>.<tag>.<data>  khóa = SHA-256(CREDENTIAL_KEY)
//   <iv>.<tag>.<data>     khóa = SHA-256(SESSION_SECRET || chuỗi mặc định)  (bản cũ)

import crypto from "node:crypto";
import { PrismaClient } from "@prisma/client";

const PUBLIC_DEV_SECRET = "mt-workspace-local-secret-key-2026";
const V2 = "v2.";
const dryRun = process.argv.includes("--dry-run");

const credentialKey = process.env.CREDENTIAL_KEY;
if (!credentialKey || credentialKey === PUBLIC_DEV_SECRET) {
  console.error("Chưa đặt CREDENTIAL_KEY riêng. Tạo bằng: openssl rand -base64 32, thêm vào .env rồi chạy lại.");
  process.exit(1);
}

const sha256 = (s) => crypto.createHash("sha256").update(s).digest();
const legacyKey = sha256(process.env.SESSION_SECRET || PUBLIC_DEV_SECRET);
const newKey = sha256(credentialKey);

function open(body, key) {
  try {
    const [iv, tag, data] = body.split(".");
    if (!iv || !tag || !data) return null;
    const d = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(data, "base64url")), d.final()]).toString("utf8");
  } catch {
    return null;
  }
}

function seal(text, key) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv("aes-256-gcm", key, iv);
  const enc = Buffer.concat([c.update(text, "utf8"), c.final()]);
  return `${V2}${iv.toString("base64url")}.${c.getAuthTag().toString("base64url")}.${enc.toString("base64url")}`;
}

const prisma = new PrismaClient();
const stats = { total: 0, alreadyV2: 0, converted: 0, unreadable: 0 };

try {
  const rows = await prisma.myBkAccount.findMany({
    where: { encryptedPassword: { not: null } },
    select: { id: true, encryptedPassword: true },
  });
  for (const row of rows) {
    stats.total++;
    const cipher = row.encryptedPassword ?? "";
    if (cipher.startsWith(V2)) {
      stats.alreadyV2++;
      continue;
    }
    const plain = open(cipher, legacyKey);
    if (plain === null) {
      // Không giải mã được bằng khóa cũ (khóa đã đổi?): để nguyên, người dùng sẽ phải nhập lại mật khẩu
      stats.unreadable++;
      continue;
    }
    const next = seal(plain, newKey);
    // Tự kiểm tra trước khi ghi: giải mã lại phải ra đúng
    if (open(next.slice(V2.length), newKey) !== plain) throw new Error("Tự kiểm tra mã hóa thất bại, dừng lại");
    if (!dryRun) {
      await prisma.myBkAccount.update({ where: { id: row.id }, data: { encryptedPassword: next } });
    }
    stats.converted++;
  }
  console.log(
    `${dryRun ? "[dry-run] " : ""}Tổng ${stats.total} · đã là v2 ${stats.alreadyV2} · ${dryRun ? "sẽ chuyển" : "đã chuyển"} ${stats.converted} · không đọc được ${stats.unreadable}`
  );
} finally {
  await prisma.$disconnect();
}
