"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";
import type { Workspace } from "@/lib/workspaces";

export function useCreateWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (name: string) =>
      (await webApi<{ workspace: Workspace }>("/api/workspaces", {
        method: "POST",
        body: JSON.stringify({ name }),
      })).workspace,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
  });
}
