import { redirect } from "next/navigation";
import AdminWorkspace from "../workspace";
import { getSignedInSession } from "@/lib/admin-auth";

export const instant = false;

export default async function AdminPage() {
  const signedIn = await getSignedInSession();
  if (!signedIn) redirect("/");
  if (signedIn.admin.role !== "admin") redirect("/super-admin");

  return (
    <AdminWorkspace admin={signedIn.admin} session={signedIn.session} />
  );
}
