import { NextResponse } from "next/server";

/** Mọi API không tồn tại: trả JSON 404 thống nhất thay vì trang HTML */
function notFound() {
  return NextResponse.json({ error: "Không tìm thấy API", code: "NOT_FOUND" }, { status: 404 });
}

export const GET = notFound;
export const POST = notFound;
export const PUT = notFound;
export const PATCH = notFound;
export const DELETE = notFound;
