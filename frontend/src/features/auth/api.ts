import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api, ApiError } from "@/lib/api";

export type Role = "admin" | "hr" | "it";

export interface CurrentUser {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export const currentUserKey = ["auth", "me"] as const;

/** The signed-in user, or null when signed out. */
export function useCurrentUser() {
  return useQuery({
    queryKey: currentUserKey,
    queryFn: async () => {
      try {
        return await api<CurrentUser>("/auth/me");
      } catch (err) {
        if (err instanceof ApiError && err.status === 401) return null;
        throw err;
      }
    },
    staleTime: Infinity,
    retry: false,
  });
}

/**
 * The signed-in user inside the authenticated layout, where AppLayout has
 * already guaranteed one exists.
 */
export function useSessionUser(): CurrentUser {
  const { data } = useCurrentUser();
  if (!data) throw new Error("useSessionUser used outside the authenticated layout");
  return data;
}

export function useAuthActions() {
  const queryClient = useQueryClient();
  return {
    /** `portal` picks the main app (admin/HR) or the IT portal sign-in. */
    async login(email: string, password: string, portal: "staff" | "it" = "staff") {
      const user = await api<CurrentUser>(portal === "it" ? "/auth/it-login" : "/auth/login", {
        method: "POST",
        body: { email, password },
      });
      queryClient.setQueryData(currentUserKey, user);
    },
    async logout() {
      await api("/auth/logout", { method: "POST" });
      queryClient.clear();
      queryClient.setQueryData(currentUserKey, null);
    },
  };
}
