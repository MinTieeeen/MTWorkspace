// Mã hóa thông tin đăng nhập dịch vụ ngoài (mật khẩu SSO myBK) bằng AES-256-GCM.
// Không phụ thuộc Next.js để script mã hóa lại dùng chung.
//
// Định dạng:
//   v2.<iv>.<tag>.<data>   khóa = SHA-256(CREDENTIAL_KEY)            (hiện hành)
//   <iv>.<tag>.<data>      khóa = SHA-256(SESSION_SECRET) (bản cũ, chỉ để đọc)

import crypto from "crypto";
import { PUBLIC_DEV_SECRET, hasStrongSecret, readSecret } from "./secrets";

const V2 = "v2.";

function sha256(secret: string): Buffer {
  return crypto.createHash("sha256").update(secret).digest();
}

/** Khóa bản cũ: dẫn xuất từ SESSION_SECRET (giữ để đọc dữ liệu đã lưu trước đây) */
function legacyKey(): Buffer {
  return sha256(process.env.SESSION_SECRET || PUBLIC_DEV_SECRET);
}

/** Khóa hiện hành. Khi phát triển mà chưa đặt CREDENTIAL_KEY thì dùng khóa cũ (có cảnh báo). */
function currentKey(): Buffer {
  return sha256(readSecret("CREDENTIAL_KEY", process.env.SESSION_SECRET || PUBLIC_DEV_SECRET));
}

/** Đã có khóa riêng để mã hóa theo v2 hay chưa */
export function canUseV2(): boolean {
  return hasStrongSecret("CREDENTIAL_KEY");
}

function seal(plainText: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([cipher.update(plainText, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${iv.toString("base64url")}.${tag.toString("base64url")}.${encrypted.toString("base64url")}`;
}

function open(body: string, key: Buffer): string | null {
  try {
    const [ivB64, tagB64, dataB64] = body.split(".");
    if (!ivB64 || !tagB64 || !dataB64) return null;
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, Buffer.from(ivB64, "base64url"));
    decipher.setAuthTag(Buffer.from(tagB64, "base64url"));
    return Buffer.concat([decipher.update(Buffer.from(dataB64, "base64url")), decipher.final()]).toString("utf8");
  } catch {
    return null;
  }
}

export function encryptCredential(plainText: string): string {
  // Có CREDENTIAL_KEY riêng thì mã hóa v2; chưa có (chỉ khi phát triển) thì giữ định dạng cũ
  return canUseV2() ? V2 + seal(plainText, currentKey()) : seal(plainText, currentKey());
}

export function decryptCredential(cipherText: string): string | null {
  if (cipherText.startsWith(V2)) return open(cipherText.slice(V2.length), currentKey());
  return open(cipherText, legacyKey());
}

export function isV2(cipherText: string): boolean {
  return cipherText.startsWith(V2);
}
