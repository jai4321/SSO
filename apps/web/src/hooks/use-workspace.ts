"use client";

import { useQuery } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";
import type { WorkspaceDetail } from "@/lib/workspaces";

export function useWorkspace(id: string) {
  return useQuery({
    queryKey: ["workspace", id],
    queryFn: async () => (await webApi<{ workspace: WorkspaceDetail }>(`/api/workspaces/${id}`)).workspace,
    enabled: Boolean(id),
  });
}
