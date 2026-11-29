import { NextResponse } from "next/server";
import { listComponentTypes } from "@/lib/analytics/component-types";
import { withSimUser } from "@/lib/analytics/sim-route";

export const dynamic = "force-dynamic";

/** Danh mục loại cột điểm thành phần */
export async function GET() {
  return withSimUser(async () => NextResponse.json({ items: await listComponentTypes() }));
}
