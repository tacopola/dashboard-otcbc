import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { QueryCache, QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ApiError } from "@/lib/api";
import { currentUserKey } from "@/features/auth/api";
import { AppRoutes } from "./routes";
import "./index.css";

// A 401 while loading data means the session expired or was revoked: drop
// the cached user so AppLayout sends them back to /login.
function handleUnauthorized(err: unknown) {
  if (err instanceof ApiError && err.status === 401) {
    queryClient.setQueryData(currentUserKey, null);
  }
}

const queryClient = new QueryClient({
  queryCache: new QueryCache({ onError: handleUnauthorized }),
  defaultOptions: {
    queries: { retry: (count, err) => !(err instanceof ApiError) && count < 2 },
  },
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  </StrictMode>
);
