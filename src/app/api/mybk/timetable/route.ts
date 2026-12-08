import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { errorResponse } from "@/lib/api-error";
import { ensureFirstSync } from "@/lib/connections/mybk-connection";
import {
  getStoredTimetable,
  revalidateTimetableFromMyBk,
  saveCourseQuickNote,
} from "@/lib/mybk-timetable";

export async function GET(request: Request) {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  const { searchParams } = new URL(request.url);
  const semesterYear = searchParams.get("semesterYear") || undefined;
  const revalidate = searchParams.get("revalidate") === "1";
  const force = searchParams.get("force") === "1";

  try {
    if (revalidate || force) {
      const targetSem =
        semesterYear ||
        (await getStoredTimetable(auth.userId)).selectedSemesterCode ||
        "20261";
      const data = await revalidateTimetableFromMyBk(auth.userId, targetSem, force);
      return NextResponse.json(data);
    }

    let data = await getStoredTimetable(auth.userId, semesterYear);
    // Đã nối myBK nhưng chưa từng tải (vd vừa kết nối, hoặc sau khi reset dữ liệu): đồng bộ lần đầu
    if (!semesterYear && (await ensureFirstSync(auth.userId, data))) {
      data = await getStoredTimetable(auth.userId);
    }
    return NextResponse.json(data);
  } catch (error) {
    const fallback = await getStoredTimetable(auth.userId, semesterYear).catch(() => null);
    return errorResponse(
      error,
      fallback && fallback.items.length > 0
        ? fallback
        : null
    );
  }
}

export async function POST(request: Request) {
  const auth = await requireUserId();
  if (auth instanceof NextResponse) return auth;
  let semesterYear: string | null = null;
  try {
    const body = await request.json();

    if (body?.action === "SAVE_NOTE") {
      const subjectCode = String(body.subjectCode || "").trim();
      const courseNote = String(body.courseNote ?? "");
      if (!subjectCode) {
        return NextResponse.json(
          { error: "Thiếu mã môn học" },
          { status: 400 }
        );
      }
      await saveCourseQuickNote(auth.userId, subjectCode, courseNote);
      return NextResponse.json({
        success: true,
        subjectCode,
        courseNote,
      });
    }

    semesterYear = String(body?.semesterYear || "20261").trim();
    const data = await revalidateTimetableFromMyBk(auth.userId, semesterYear, true);
    return NextResponse.json(data);
  } catch (error) {
    // Đồng bộ lỗi: trả dữ liệu đã lưu trong CSDL kèm cảnh báo (lỗi lưu ghi chú thì báo lỗi thường)
    if (semesterYear === null) {
      const message = error instanceof Error ? error.message : "Lưu thất bại";
      return NextResponse.json({ error: message }, { status: 500 });
    }
    const fallback = await getStoredTimetable(auth.userId, semesterYear).catch(() => null);
    return errorResponse(error, fallback && fallback.items.length > 0 ? fallback : null);
  }
}
