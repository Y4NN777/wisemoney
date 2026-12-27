import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMasterKey } from "@/vault/masterKeyContext.ts";
import { masterKeyScope } from "@/hooks/useFinancialState.ts";
import { loadFirstSessionState, updateFirstSessionState, type FirstSessionState } from "./firstSession.ts";
import { saveStartingAccounts, type StartingAccount } from "./startingAccounts.ts";

const queryKey = (scope: string) => ["firstSession", scope] as const;

export function useFirstSessionState() {
  const masterKey = useMasterKey();
  return useQuery({ queryKey: queryKey(masterKeyScope(masterKey)), queryFn: () => loadFirstSessionState(masterKey) });
}

export function useUpdateFirstSession() {
  const masterKey = useMasterKey();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<FirstSessionState>) => updateFirstSessionState(patch, masterKey),
    onSettled: () => queryClient.invalidateQueries({ queryKey: queryKey(masterKeyScope(masterKey)) }),
  });
}

export function useSaveStartingAccounts() {
  const masterKey = useMasterKey();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { chosen: readonly StartingAccount[]; defaultAccountNames: readonly string[] }) => saveStartingAccounts({ ...input, masterKey }),
    onSettled: () => Promise.all([["financialState"], ["currencyContext"], queryKey(masterKeyScope(masterKey))].map((key) => queryClient.invalidateQueries({ queryKey: key }))),
  });
}
