import { Navigate, Outlet } from "react-router";
import { useCurrentUser } from "@/features/auth/api";
import { AppShell } from "./AppShell";

/** Every signed-in page: requires a session, then renders the sidebar shell. */
export function AppLayout() {
  const { data: user, isPending } = useCurrentUser();

  if (isPending) return null;
  if (!user) return <Navigate to="/login" replace />;

  return (
    <AppShell user={user}>
      <Outlet />
    </AppShell>
  );
}
