"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";
import type { WorkspaceMemberRole } from "@/lib/workspaces";

export function useInviteWorkspaceMember(workspaceId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: { userId: string; membershipRole: WorkspaceMemberRole }) =>
      webApi(`/api/workspaces/${workspaceId}/invitations`, {
        method: "POST",
        body: JSON.stringify(input),
      }),
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspace", workspaceId] }),
        queryClient.invalidateQueries({ queryKey: ["workspace-inviteable-users", workspaceId] }),
      ]);
    },
  });
}
