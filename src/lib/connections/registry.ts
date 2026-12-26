// Chuẩn hóa trạng thái mọi kết nối của một người dùng thành một danh sách.
// Không gọi dịch vụ ngoài: chỉ đọc database, nên nhanh và gọi thường xuyên được.

import { prisma } from "@/lib/prisma";
import { getFeatureFlags } from "@/lib/features/eligibility";
import { decodeMyBkJwt } from "@/lib/mybk";
import { isGoogleOAuthConfigured } from "@/lib/google-auth";
import { getLinkView } from "@/lib/telegram/link";
import {
  worstState,
  type ConnectionView,
  type ConnectionsPayload,
  type ConnState,
} from "./types";

export { googleCapabilities } from "./scopes";
import { googleCapabilities } from "./scopes";

const iso = (d: Date | null | undefined) => (d ? d.toISOString() : null);

function mapAuthState(authState: string | null | undefined): ConnState {
  if (authState === "NEEDS_REAUTH") return "NEEDS_REAUTH";
  if (authState === "BACKOFF") return "BACKOFF";
  return "CONNECTED";
}

export async function listConnections(userId: string): Promise<ConnectionsPayload | null> {
  const [user, googleAccounts, mybk, cse, features, telegram] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, name: true, primaryEmail: true, avatarUrl: true },
    }),
    prisma.googleAccount.findMany({
      where: { userId },
      orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
      select: {
        id: true,
        email: true,
        accountType: true,
        isPrimary: true,
        scope: true,
        refreshToken: true,
        lastSyncedAt: true,
      },
    }),
    prisma.myBkAccount.findUnique({
      where: { userId },
      select: {
        studentId: true,
        jwtToken: true,
        tokenExpiresAt: true,
        storePassword: true,
        encryptedPassword: true,
        ssoUsername: true,
        authState: true,
        lastError: true,
        nextAttemptAt: true,
        lastSyncedAt: true,
      },
    }),
    prisma.projectCseConnection.findUnique({ where: { userId } }),
    getFeatureFlags(userId),
    getLinkView(userId),
  ]);
  if (!user) return null;

  const connections: ConnectionView[] = [];

  // ----- Google: mỗi tài khoản một dòng -----
  for (const g of googleAccounts) {
    connections.push({
      provider: "GOOGLE",
      key: `GOOGLE:${g.id}`,
      accountId: g.id,
      label: g.email,
      // Không có refresh token thì token hết hạn sau ~1 giờ và không tự gia hạn được
      state: g.refreshToken ? "CONNECTED" : "NEEDS_REAUTH",
      isPrimary: g.isPrimary,
      accountType: g.accountType === "HCMUT" ? "HCMUT" : "PERSONAL",
      capabilities: googleCapabilities(g.scope),
      lastSyncedAt: iso(g.lastSyncedAt),
    });
  }

  // ----- myBK -----
  if (!mybk) {
    connections.push({ provider: "MYBK", key: "MYBK", label: null, state: "NOT_CONNECTED", lastSyncedAt: null });
  } else {
    const background = Boolean(mybk.storePassword && mybk.encryptedPassword && mybk.ssoUsername);
    const expMs = mybk.tokenExpiresAt
      ? Number(mybk.tokenExpiresAt)
      : decodeMyBkJwt(mybk.jwtToken).exp ?? 0;
    let state = mapAuthState(mybk.authState);
    // Token đã hết hạn mà không bật đồng bộ nền: lần đồng bộ tới chắc chắn cần người dùng đăng nhập lại
    if (state === "CONNECTED" && !background && expMs < Date.now()) state = "NEEDS_REAUTH";
    connections.push({
      provider: "MYBK",
      key: "MYBK",
      label: mybk.studentId,
      state,
      backgroundSync: background,
      lastSyncedAt: iso(mybk.lastSyncedAt),
      retryAt: state === "BACKOFF" ? iso(mybk.nextAttemptAt) : null,
      lastError: mybk.lastError,
    });
  }

  // ----- Hệ thống đồ án: kế thừa Google @hcmut.edu.vn -----
  const hasHcmut = googleAccounts.some((g) => g.accountType === "HCMUT");
  // Chỉ có với sinh viên đủ điều kiện (không nêu lý do khi ẩn)
  if (features.thesis) connections.push({
    provider: "PROJECT_CSE",
    key: "PROJECT_CSE",
    label: hasHcmut ? googleAccounts.find((g) => g.accountType === "HCMUT")!.email : null,
    state: !hasHcmut ? "NOT_CONNECTED" : mapAuthState(cse?.authState),
    requires: [{ provider: "GOOGLE", accountType: "HCMUT", satisfied: hasHcmut }],
    lastSyncedAt: iso(cse?.lastSyncedAt),
    lastError: cse?.lastError ?? null,
  });

  // ----- Telegram -----
  connections.push({
    provider: "TELEGRAM",
    key: "TELEGRAM",
    label: telegram.username ? `@${telegram.username}` : telegram.firstName,
    state: telegram.status === "ACTIVE" ? "CONNECTED" : "NOT_CONNECTED",
    lastSyncedAt: null,
    lastError: telegram.status === "BLOCKED" ? "BLOCKED" : null,
  });

  return {
    user,
    connections,
    overall: worstState(connections),
    isGoogleConfigured: isGoogleOAuthConfigured(),
    features,
  };
}

// =============================================================================================
// Thao tác trên tài khoản Google
// =============================================================================================

export class ConnActionError extends Error {
  constructor(message: string, public readonly status: number, public readonly code: string) {
    super(message);
    this.name = "ConnActionError";
  }
}

/** Gỡ một tài khoản Google: giữ ít nhất một tài khoản; gỡ tài khoản chính thì chuyển "chính" sang tài khoản khác */
export async function unlinkGoogleAccount(userId: string, accountId: string) {
  const accounts = await prisma.googleAccount.findMany({
    where: { userId },
    orderBy: { createdAt: "asc" },
    select: { id: true, isPrimary: true },
  });
  const target = accounts.find((a) => a.id === accountId);
  if (!target) throw new ConnActionError("Không tìm thấy tài khoản này", 404, "NOT_FOUND");
  if (accounts.length <= 1) {
    throw new ConnActionError(
      "Cần giữ ít nhất một tài khoản Google để đăng nhập",
      409,
      "LAST_ACCOUNT"
    );
  }
  const nextPrimary = target.isPrimary ? accounts.find((a) => a.id !== accountId) ?? null : null;
  await prisma.$transaction([
    prisma.googleAccount.delete({ where: { id: target.id } }),
    ...(nextPrimary
      ? [prisma.googleAccount.update({ where: { id: nextPrimary.id }, data: { isPrimary: true } })]
      : []),
  ]);
}

export async function setPrimaryGoogleAccount(userId: string, accountId: string) {
  const owned = await prisma.googleAccount.findFirst({
    where: { id: accountId, userId },
    select: { id: true },
  });
  if (!owned) throw new ConnActionError("Không tìm thấy tài khoản này", 404, "NOT_FOUND");
  await prisma.$transaction([
    prisma.googleAccount.updateMany({ where: { userId }, data: { isPrimary: false } }),
    prisma.googleAccount.update({ where: { id: accountId }, data: { isPrimary: true } }),
  ]);
}
