import { NextRequest, NextResponse } from "next/server";
import { listConnections, setPrimaryGoogleAccount } from "@/lib/connections/registry";
import { withConnUser } from "@/lib/connections/route-utils";

export const dynamic = "force-dynamic";

/** POST /api/connections/google/primary { accountId }: đổi tài khoản Google chính */
export async function POST(request: NextRequest) {
  return withConnUser(async (userId) => {
    const body = (await request.json().catch(() => null)) as { accountId?: unknown } | null;
    const accountId = typeof body?.accountId === "string" ? body.accountId : "";
    await setPrimaryGoogleAccount(userId, accountId);
    return NextResponse.json(await listConnections(userId));
  });
}
