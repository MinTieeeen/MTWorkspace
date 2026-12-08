import { NextRequest, NextResponse } from "next/server";
import { getPreferences, savePreferences } from "@/lib/notifications/notify";
import { readJson, withNotifyUser } from "@/lib/notifications/route";

export const dynamic = "force-dynamic";

export async function GET() {
  return withNotifyUser(async (userId) => NextResponse.json(await getPreferences(userId)));
}

/** Ghi tùy chọn: { preferences?: [{type, inApp, telegram, leadMinutes}], settings?: {...} } */
export async function PUT(request: NextRequest) {
  return withNotifyUser(async (userId) => {
    await savePreferences(userId, await readJson(request));
    return NextResponse.json(await getPreferences(userId));
  });
}
