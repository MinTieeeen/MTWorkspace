import type { Metadata } from "next";
import { ConnectionsCenter } from "@/components/connections/connections-center";

export const metadata: Metadata = { title: "Kết nối tài khoản" };

export default function ConnectionsPage() {
  return <ConnectionsCenter />;
}
