import type { Metadata } from "next";
import { NotificationSettingsPage } from "@/components/notifications/notification-settings";

export const metadata: Metadata = { title: "Cài đặt thông báo" };

export default function Page() {
  return <NotificationSettingsPage />;
}
