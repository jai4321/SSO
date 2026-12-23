"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";

export function useRemoveWorkspaceMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) =>
      webApi(`/api/workspaces/${workspaceId}/members/${userId}`, { method: "DELETE" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] }),
  });
}
