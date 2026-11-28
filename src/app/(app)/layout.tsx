import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { Dock } from "@/components/layout/dock";
import { CommandPalette } from "@/components/layout/command-palette";
import { Header } from "@/components/layout/header";
import { AuthWatcher } from "@/components/auth/auth-watcher";
import { ConnectionsProvider } from "@/components/connections/connections-provider";
import { getSessionUserId } from "@/lib/google-auth";
import { sanitizeNextPath } from "@/lib/auth/session-token";

/** Khung của các trang trong workspace: chỉ hiện khi đã đăng nhập */
export default async function AppLayout({ children }: { children: React.ReactNode }) {
  // Middleware đã kiểm tra chữ ký phiên; ở đây kiểm tra thêm người dùng còn tồn tại trong database
  if (!(await getSessionUserId())) {
    const path = sanitizeNextPath((await headers()).get("x-mt-path"));
    redirect(path === "/" ? "/login" : `/login?next=${encodeURIComponent(path)}`);
  }

  return (
    <ConnectionsProvider>
      <AuthWatcher />
      <div className="flex h-screen flex-col overflow-hidden">
        <Header />
        {/* pb-28: chừa chỗ cho dock nổi ở cạnh dưới */}
        <main className="flex-1 overflow-y-auto px-4 pb-28 pt-6 sm:px-6">{children}</main>
      </div>
      <Dock />
      <CommandPalette />
    </ConnectionsProvider>
  );
}
