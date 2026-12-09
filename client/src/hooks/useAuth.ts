/**
 * TanStack Query hook for owner authentication state and login/setup/logout mutations.
 */
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  fetchCurrentSession,
  loginRequest,
  logoutRequest,
  setupOwnerRequest,
  type AuthSession,
  type LoginPayload,
  type SetupPayload,
} from "../api/auth.js";

export const AUTH_QUERY_KEY = ["auth", "me"] as const;

export function useAuth() {
  const queryClient = useQueryClient();

  const sessionQuery = useQuery<AuthSession>({
    queryKey: AUTH_QUERY_KEY,
    queryFn: fetchCurrentSession,
    retry: false,
    staleTime: 5 * 60 * 1000,
  });

  const loginMutation = useMutation({
    mutationFn: (payload: LoginPayload) => loginRequest(payload),
    onSuccess: (session) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, session);
    },
  });

  const setupMutation = useMutation({
    mutationFn: (payload: SetupPayload) => setupOwnerRequest(payload),
    onSuccess: (session) => {
      queryClient.setQueryData(AUTH_QUERY_KEY, session);
    },
  });

  const logoutMutation = useMutation({
    mutationFn: logoutRequest,
    onSuccess: () => {
      queryClient.removeQueries();
    },
  });

  return {
    session: sessionQuery.data ?? null,
    isLoading: sessionQuery.isLoading,
    loginMutation,
    setupMutation,
    logoutMutation,
  };
}
