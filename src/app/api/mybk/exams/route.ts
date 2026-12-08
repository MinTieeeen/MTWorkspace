import { NextResponse } from "next/server";
import { requireUserId } from "@/lib/auth/require-user";
import { errorResponse } from "@/lib/api-error";
import { ensureFirstSync } from "@/lib/connections/mybk-connection";
import {
  ExamPrepStatus,
  getStoredExams,
  revalidateExamsFromMyBk,
  updateExamPrepAndNote,
} from "@/lib/mybk-exams";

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
        (await getStoredExams(auth.userId)).selectedSemesterCode ||
        "20261";
      const data = await revalidateExamsFromMyBk(auth.userId, targetSem, force);
      return NextResponse.json(data);
    }

    let data = await getStoredExams(auth.userId, semesterYear);
    // Đã nối myBK nhưng chưa từng tải (vd vừa kết nối, hoặc sau khi reset dữ liệu): đồng bộ lần đầu
    if (!semesterYear && (await ensureFirstSync(auth.userId, data))) {
      data = await getStoredExams(auth.userId);
    }
    return NextResponse.json(data);
  } catch (error) {
    const fallback = await getStoredExams(auth.userId, semesterYear).catch(() => null);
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

    if (body?.action === "UPDATE_PREP") {
      const examId = Number(body.examId);
      if (!examId) {
        return NextResponse.json(
          { error: "Thiếu mã ca thi" },
          { status: 400 }
        );
      }
      const prepStatus = body.prepStatus as ExamPrepStatus | undefined;
      const personalNote =
        body.personalNote !== undefined ? String(body.personalNote) : undefined;

      await updateExamPrepAndNote({
        userId: auth.userId,
        examId,
        prepStatus,
        personalNote,
      });

      return NextResponse.json({
        success: true,
        examId,
        prepStatus,
        personalNote,
      });
    }

    semesterYear = String(body?.semesterYear || "20261").trim();
    const data = await revalidateExamsFromMyBk(auth.userId, semesterYear, true);
    return NextResponse.json(data);
  } catch (error) {
    // Đồng bộ lỗi: trả dữ liệu đã lưu trong CSDL kèm cảnh báo (lỗi lưu ghi chú thì báo lỗi thường)
    if (semesterYear === null) {
      const message = error instanceof Error ? error.message : "Lưu thất bại";
      return NextResponse.json({ error: message }, { status: 500 });
    }
    const fallback = await getStoredExams(auth.userId, semesterYear).catch(() => null);
    return errorResponse(error, fallback && fallback.items.length > 0 ? fallback : null);
  }
}
