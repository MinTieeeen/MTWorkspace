// Truy cập DB cho đợt mô phỏng điểm. Mọi hàm đều lọc theo userId của phiên.

import type { GradeSimulation, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import {
  parseSemesters,
  parseSettings,
  SIM_PURPOSES,
  type SimCreateInput,
  type SimPatchInput,
  type SimPurpose,
  type SimulationDoc,
  type SimulationSummary,
} from "./sim-doc";

const MAX_SIMS = 50;

const purposeOf = (p: string): SimPurpose => (SIM_PURPOSES.includes(p as SimPurpose) ? (p as SimPurpose) : "FORECAST");

function toDoc(r: GradeSimulation): SimulationDoc {
  return {
    id: r.id,
    name: r.name,
    purpose: purposeOf(r.purpose),
    note: r.note,
    semesterCode: r.semesterCode,
    // Dữ liệu trong DB đã qua kiểm tra lúc ghi; parse lại để chắc kiểu khi đọc (nhận cả dạng cũ: mảng môn)
    semesters: safe(() => parseSemesters(r.coursesJson, r.semesterCode), []),
    settings: parseSettings(r.settingsJson),
    createdAt: r.createdAt.toISOString(),
    updatedAt: r.updatedAt.toISOString(),
  };
}

function safe<T>(fn: () => T, fallback: T): T {
  try {
    return fn();
  } catch {
    return fallback;
  }
}

export async function listSims(userId: string): Promise<SimulationSummary[]> {
  const rows = await prisma.gradeSimulation.findMany({
    where: { userId },
    orderBy: { updatedAt: "desc" },
    take: MAX_SIMS,
  });
  return rows.map((r) => {
    const d = toDoc(r);
    return {
      id: d.id,
      name: d.name,
      purpose: d.purpose,
      semesterCode: d.semesterCode,
      semesterCount: d.semesters.length,
      courseCount: d.semesters.reduce((a, s) => a + s.courses.filter((c) => !c.removed).length, 0),
      updatedAt: d.updatedAt,
    };
  });
}

export async function getSim(userId: string, id: string): Promise<SimulationDoc | null> {
  const r = await prisma.gradeSimulation.findFirst({ where: { id, userId } });
  return r ? toDoc(r) : null;
}

export class SimLimitError extends Error {
  status = 409;
}

export async function createSim(userId: string, input: SimCreateInput): Promise<SimulationDoc> {
  const count = await prisma.gradeSimulation.count({ where: { userId } });
  if (count >= MAX_SIMS) throw new SimLimitError(`Tối đa ${MAX_SIMS} đợt mô phỏng`);
  const r = await prisma.gradeSimulation.create({
    data: {
      userId,
      name: input.name,
      purpose: input.purpose,
      note: input.note,
      semesterCode: input.semesters[0].code,
      coursesJson: input.semesters as unknown as Prisma.InputJsonValue,
      settingsJson: input.settings as unknown as Prisma.InputJsonValue,
    },
  });
  return toDoc(r);
}

export async function duplicateSim(userId: string, id: string): Promise<SimulationDoc | null> {
  const src = await getSim(userId, id);
  if (!src) return null;
  return createSim(userId, {
    name: `${src.name} (bản sao)`.slice(0, 80),
    purpose: src.purpose,
    note: src.note,
    semesters: src.semesters,
    settings: src.settings,
  });
}

export async function updateSim(userId: string, id: string, patch: SimPatchInput): Promise<SimulationDoc | null> {
  const data: Prisma.GradeSimulationUpdateManyMutationInput = {};
  if (patch.name !== undefined) data.name = patch.name;
  if (patch.purpose !== undefined) data.purpose = patch.purpose;
  if (patch.note !== undefined) data.note = patch.note;
  if (patch.semesters !== undefined) {
    data.coursesJson = patch.semesters as unknown as Prisma.InputJsonValue;
    data.semesterCode = patch.semesters[0].code;
  }
  if (patch.settings !== undefined) data.settingsJson = patch.settings as unknown as Prisma.InputJsonValue;
  const res = await prisma.gradeSimulation.updateMany({ where: { id, userId }, data });
  if (res.count === 0) return null;
  return getSim(userId, id);
}

export async function deleteSim(userId: string, id: string): Promise<boolean> {
  const res = await prisma.gradeSimulation.deleteMany({ where: { id, userId } });
  return res.count > 0;
}
