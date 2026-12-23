"use client";

import { useQuery } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";
import type { InviteableWorkspaceUser } from "@/lib/workspaces";

export function useInviteableWorkspaceUsers(workspaceId: string, search: string) {
  const params = new URLSearchParams();
  if (search.trim()) params.set("search", search.trim());
  const suffix = params.size ? `?${params}` : "";

  return useQuery({
    queryKey: ["workspace-inviteable-users", workspaceId, search.trim()],
    queryFn: () =>
      webApi<{ users: InviteableWorkspaceUser[] }>(
        `/api/workspaces/${workspaceId}/inviteable-users${suffix}`,
      ),
    enabled: Boolean(workspaceId),
  });
}
