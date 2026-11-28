import { NextRequest, NextResponse } from "next/server";
import { listConnections, unlinkGoogleAccount } from "@/lib/connections/registry";
import { withConnUser } from "@/lib/connections/route-utils";

export const dynamic = "force-dynamic";

/** DELETE /api/connections/google/[id]: gỡ một tài khoản Google (không gỡ được tài khoản cuối cùng) */
export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return withConnUser(async (userId) => {
    await unlinkGoogleAccount(userId, id);
    return NextResponse.json(await listConnections(userId));
  });
}
