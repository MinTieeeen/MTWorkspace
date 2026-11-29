import { NextRequest, NextResponse } from "next/server";
import { parsePatch } from "@/lib/analytics/sim-doc";
import { deleteSim, getSim, updateSim } from "@/lib/analytics/sim-repo";
import { readJson, simNotFound, withSimUser } from "@/lib/analytics/sim-route";

export const dynamic = "force-dynamic";
type Ctx = { params: Promise<{ id: string }> };

export async function GET(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return withSimUser(async (userId) => {
    const doc = await getSim(userId, id);
    return doc ? NextResponse.json(doc) : simNotFound();
  });
}

export async function PATCH(request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return withSimUser(async (userId) => {
    const doc = await updateSim(userId, id, parsePatch(await readJson(request)));
    return doc ? NextResponse.json(doc) : simNotFound();
  });
}

export async function DELETE(_request: NextRequest, { params }: Ctx) {
  const { id } = await params;
  return withSimUser(async (userId) => ((await deleteSim(userId, id)) ? NextResponse.json({ ok: true }) : simNotFound()));
}
