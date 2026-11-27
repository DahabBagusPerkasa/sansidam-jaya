import { redirect } from "next/navigation";
import AdminWorkspace from "../workspace";
import { getSignedInAdmin } from "@/lib/admin-auth";

export const instant = false;

export default async function SuperAdminPage() {
  const admin = await getSignedInAdmin();
  if (!admin) redirect("/");
  if (admin.role !== "super-admin") redirect("/admin");

  return <AdminWorkspace role={admin.role} />;
}
