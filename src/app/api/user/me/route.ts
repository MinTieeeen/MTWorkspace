import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { ConnActionError, unlinkGoogleAccount } from "@/lib/connections/registry";
import { googleCapabilities } from "@/lib/connections/scopes";
import {
  getSessionUserId,
  isGoogleOAuthConfigured,
} from "@/lib/google-auth";

export async function GET() {
  const isGoogleConfigured = isGoogleOAuthConfigured();

  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({
        user: null,
        isGoogleConfigured,
      });
    }

    const user = await prisma.user.findUnique({
      where: { id: userId },
      include: {
        googleAccounts: {
          orderBy: [{ isPrimary: "desc" }, { createdAt: "asc" }],
          select: {
            id: true,
            email: true,
            displayName: true,
            avatarUrl: true,
            accountType: true,
            isPrimary: true,
            lastSyncedAt: true,
            scope: true,
          },
        },
      },
    });

    // Không trả chuỗi scope thô, chỉ trả quyền đã cấp
    const safeUser = user
      ? {
          ...user,
          googleAccounts: user.googleAccounts.map(({ scope, ...acc }) => ({
            ...acc,
            capabilities: googleCapabilities(scope),
          })),
        }
      : null;

    return NextResponse.json({
      user: safeUser,
      isGoogleConfigured,
    });
  } catch {
    return NextResponse.json({
      user: null,
      isGoogleConfigured,
      dbOffline: true,
    });
  }
}

/** Route cũ, giữ để tương thích: dùng chung logic với DELETE /api/connections/google/[id] */
export async function DELETE(request: NextRequest) {
  const userId = await getSessionUserId();
  if (!userId) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để tiếp tục", code: "UNAUTHENTICATED" },
      { status: 401 }
    );
  }
  const accountId = request.nextUrl.searchParams.get("accountId");
  if (!accountId) {
    return NextResponse.json({ error: "Missing accountId" }, { status: 400 });
  }
  try {
    await unlinkGoogleAccount(userId, accountId);
  } catch (err) {
    if (err instanceof ConnActionError) {
      return NextResponse.json({ error: err.message, code: err.code }, { status: err.status });
    }
    throw err;
  }
  return NextResponse.json({ success: true });
}
