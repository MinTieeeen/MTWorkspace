// Route cũ, giữ để tương thích: dùng chung logic với /api/connections/mybk
import { NextRequest, NextResponse } from "next/server";
import { connectMyBk, disconnectMyBk, type MyBkConnectInput } from "@/lib/connections/mybk-connection";
import { withConnUser } from "@/lib/connections/route-utils";

export async function POST(request: NextRequest) {
  return withConnUser(async (userId) => {
    const body = ((await request.json().catch(() => null)) ?? {}) as MyBkConnectInput;
    return NextResponse.json(await connectMyBk(userId, body));
  });
}

export async function DELETE() {
  return withConnUser(async (userId) => {
    await disconnectMyBk(userId);
    return NextResponse.json({ success: true });
  });
}
