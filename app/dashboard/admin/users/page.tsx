import type { Metadata } from "next";
import { UsersConsole } from "@/components/admin/consoles/users-console";

export const metadata: Metadata = { title: "Users" };

export default function AdminUsersPage() {
  return <UsersConsole />;
}
