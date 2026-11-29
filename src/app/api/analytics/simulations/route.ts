import { NextRequest, NextResponse } from "next/server";
import { parseCreate } from "@/lib/analytics/sim-doc";
import { createSim, duplicateSim, listSims } from "@/lib/analytics/sim-repo";
import { readJson, simNotFound, withSimUser } from "@/lib/analytics/sim-route";

export const dynamic = "force-dynamic";

export async function GET() {
  return withSimUser(async (userId) => NextResponse.json({ items: await listSims(userId) }));
}

/** Tạo đợt mới, hoặc nhân bản khi body là `{ copyFrom: id }` */
export async function POST(request: NextRequest) {
  return withSimUser(async (userId) => {
    const body = await readJson(request);
    if (body && typeof body === "object" && typeof (body as { copyFrom?: unknown }).copyFrom === "string") {
      const doc = await duplicateSim(userId, (body as { copyFrom: string }).copyFrom);
      return doc ? NextResponse.json(doc, { status: 201 }) : simNotFound();
    }
    return NextResponse.json(await createSim(userId, parseCreate(body)), { status: 201 });
  });
}
