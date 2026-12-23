"use client";

import { useQuery } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";
import type { Workspace } from "@/lib/workspaces";

export function useWorkspaces() {
  return useQuery({
    queryKey: ["workspaces"],
    queryFn: () => webApi<{ workspaces: Workspace[] }>("/api/workspaces"),
  });
}
