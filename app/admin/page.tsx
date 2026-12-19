import { redirect } from "next/navigation";
import { getAdminSession } from "@/lib/auth";
import { AdminApp } from "./AdminApp";

export const dynamic = "force-dynamic";
export const metadata = { title: "Admin", robots: { index: false, follow: false } };

export default async function AdminPage() {
  const admin = await getAdminSession();
  if (!admin) redirect("/admin/login");
  return <AdminApp email={admin.email} />;
}
