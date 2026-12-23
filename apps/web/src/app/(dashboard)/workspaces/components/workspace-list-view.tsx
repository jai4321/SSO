"use client";

import { useMemo, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { ORGANIZATION_PERMISSION } from "@onesys/contracts/keys/organization-permissions";
import { DataTable, type DataTableColumn, type DataTableQuery } from "@/components/data-table";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useCreateWorkspace } from "@/hooks/use-create-workspace";
import { useCan } from "@/hooks/use-can";
import { useWorkspaces } from "@/hooks/use-workspaces";
import type { Workspace } from "@/lib/workspaces";

const PAGE_SIZE = 10;
const EMPTY_WORKSPACES: Workspace[] = [];
const errorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;
const formatCreatedAt = (value: string) =>
  new Intl.DateTimeFormat("en-US", { month: "short", day: "2-digit", year: "numeric" }).format(new Date(value));

export function WorkspaceListView() {
  const canCreate = useCan(ORGANIZATION_PERMISSION.createWorkspace);
  const workspacesQuery = useWorkspaces();
  const createWorkspace = useCreateWorkspace();
  const [query, setQuery] = useState<DataTableQuery>({ search: "", filters: {}, page: 1, pageSize: PAGE_SIZE });
  const [dialogOpen, setDialogOpen] = useState(false);
  const [name, setName] = useState("");
  const [formError, setFormError] = useState<string>();
  const allWorkspaces = workspacesQuery.data?.workspaces ?? EMPTY_WORKSPACES;
  const filtered = useMemo(() => {
    const needle = query.search.trim().toLowerCase();
    return allWorkspaces.filter((workspace) => !needle || workspace.name.toLowerCase().includes(needle));
  }, [allWorkspaces, query.search]);
  const start = (query.page - 1) * query.pageSize;
  const rows = filtered.slice(start, start + query.pageSize);

  const columns: DataTableColumn<Workspace>[] = [
    { id: "name", header: "Workspace", cell: (workspace) => <span className="font-medium">{workspace.name}</span> },
    {
      id: "createdBy",
      header: "Created by",
      cell: (workspace) => workspace.createdByName ?? "Unknown",
    },
    { id: "created", header: "Created on", cell: (workspace) => formatCreatedAt(workspace.createdAt) },
    {
      id: "actions",
      header: "",
      headerClassName: "w-28",
      cell: (workspace) => (
        <Button variant="outline" size="sm" render={<Link href={`/workspaces/${workspace.id}`} />} nativeButton={false}>
          Open
        </Button>
      ),
    },
  ];

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const trimmed = name.trim();
    if (!trimmed) {
      setFormError("Enter a workspace name.");
      return;
    }
    setFormError(undefined);
    try {
      await createWorkspace.mutateAsync(trimmed);
      toast.success("Workspace created.");
      setDialogOpen(false);
      setName("");
    } catch (error) {
      setFormError(errorMessage(error, "Could not create workspace."));
    }
  };

  const pageStyle = { "--primary": "oklch(0.56 0.21 255)", "--primary-foreground": "oklch(0.99 0 0)" } as CSSProperties;
  const listError = workspacesQuery.error ? errorMessage(workspacesQuery.error, "Could not load workspaces.") : undefined;

  return (
    <section className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6" style={pageStyle}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-sm text-muted-foreground">
            <Link href="/dashboard" className="font-medium text-primary hover:underline">Dashboard</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">Workspaces</span>
          </nav>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">Workspaces</h1>
          <p className="mt-2 text-base text-muted-foreground sm:text-lg">View the workspaces you can access and manage their members.</p>
        </div>
        {canCreate && (
          <Button className="h-11 gap-2 px-5" onClick={() => { setName(""); setFormError(undefined); setDialogOpen(true); }}>
            <Plus className="size-4" /> Create workspace
          </Button>
        )}
      </div>

      <DataTable
        columns={columns}
        data={rows}
        getRowId={(workspace) => workspace.id}
        query={query}
        onQueryChange={setQuery}
        totalItems={filtered.length}
        searchLabel="Search workspaces"
        searchPlaceholder="Search workspaces"
        itemLabel={{ singular: "workspace", plural: "workspaces" }}
        isLoading={workspacesQuery.isLoading}
        isFetching={workspacesQuery.isFetching}
        errorMessage={listError}
        onRetry={() => void workspacesQuery.refetch()}
        emptyMessage="No workspaces match your search."
      />

      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleCreate}>
            <DialogHeader>
              <DialogTitle>Create workspace</DialogTitle>
              <DialogDescription>Give this workspace a name. You’ll be added as its ADMIN.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-2">
              <Label htmlFor="workspace-name">Name</Label>
              <Input id="workspace-name" maxLength={150} value={name} onChange={(event) => setName(event.target.value)} autoFocus />
              {formError && <p role="alert" className="text-sm text-destructive">{formError}</p>}
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setDialogOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={createWorkspace.isPending}>{createWorkspace.isPending ? "Creating…" : "Create workspace"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
