"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { webApi } from "@/lib/web-api";

export function useDeleteWorkspace() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => webApi(`/api/workspaces/${id}`, { method: "DELETE" }),
    onSuccess: async (_data, id) => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["workspaces"] }),
        queryClient.removeQueries({ queryKey: ["workspace", id] }),
      ]);
    },
  });
}
