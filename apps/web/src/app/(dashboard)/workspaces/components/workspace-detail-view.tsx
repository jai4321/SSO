"use client";

import { useRef, useState, type CSSProperties, type FormEvent } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, UserPlus, UserRoundX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Spinner } from "@/components/ui/spinner";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useDeleteWorkspace } from "@/hooks/use-delete-workspace";
import { useInviteWorkspaceMember } from "@/hooks/use-invite-workspace-member";
import { useInviteableWorkspaceUsers } from "@/hooks/use-inviteable-workspace-users";
import { useRemoveWorkspaceMember } from "@/hooks/use-remove-workspace-member";
import { useWorkspace } from "@/hooks/use-workspace";
import { useAuthStore } from "@/stores/auth-store";
import type { InviteableWorkspaceUser, WorkspaceMemberRole } from "@/lib/workspaces";

const errorMessage = (error: unknown, fallback: string) => error instanceof Error ? error.message : fallback;

export function WorkspaceDetailView({ workspaceId }: { workspaceId: string }) {
  const user = useAuthStore((state) => state.user);
  const router = useRouter();
  const workspaceQuery = useWorkspace(workspaceId);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [userInputValue, setUserInputValue] = useState("");
  const [inviteUsersOpen, setInviteUsersOpen] = useState(false);
  const inviteUserPickerRef = useRef<HTMLDivElement>(null);
  const [selectedUser, setSelectedUser] = useState<InviteableWorkspaceUser | null>(null);
  const [membershipRole, setMembershipRole] = useState<WorkspaceMemberRole>("MEMBER");
  const [inviteError, setInviteError] = useState<string>();
  const inviteableUsersQuery = useInviteableWorkspaceUsers(workspaceId, search);
  const inviteMember = useInviteWorkspaceMember(workspaceId);
  const removeMember = useRemoveWorkspaceMember(workspaceId);
  const deleteWorkspace = useDeleteWorkspace();
  const workspace = workspaceQuery.data;
  const canManage = user?.organizationRole === "SUPERADMIN" || workspace?.membershipRole === "ADMIN";
  const busy = inviteMember.isPending || removeMember.isPending || deleteWorkspace.isPending;

  const handleInvite = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!selectedUser) {
      setInviteError("Choose an organization user to invite.");
      return;
    }
    setInviteError(undefined);
    try {
      await inviteMember.mutateAsync({ userId: selectedUser.id, membershipRole });
      toast.success("Workspace invitation added.");
      setInviteOpen(false);
      setSelectedUser(null);
      setSearch("");
      setUserInputValue("");
      setInviteUsersOpen(false);
    } catch (error) {
      setInviteError(errorMessage(error, "Could not invite this user."));
    }
  };

  const handleRemove = async (memberId: string, memberName: string) => {
    if (!window.confirm(`Remove ${memberName} from this workspace?`)) return;
    try {
      await removeMember.mutateAsync(memberId);
      toast.success("Workspace member removed.");
    } catch (error) {
      toast.error(errorMessage(error, "Could not remove this member."));
    }
  };

  const handleDelete = async () => {
    if (!workspace || !window.confirm(`Delete the workspace “${workspace.name}”?`)) return;
    try {
      await deleteWorkspace.mutateAsync(workspace.id);
      toast.success("Workspace deleted.");
      router.push("/workspaces");
    } catch (error) {
      toast.error(errorMessage(error, "Could not delete this workspace."));
    }
  };

  const pageStyle = { "--primary": "oklch(0.56 0.21 255)", "--primary-foreground": "oklch(0.99 0 0)" } as CSSProperties;

  if (workspaceQuery.isLoading) {
    return <div className="grid flex-1 place-items-center"><Spinner label="Loading workspace…" showLabel /></div>;
  }
  if (workspaceQuery.error || !workspace) {
    return (
      <section className="mx-auto grid w-full max-w-xl flex-1 place-items-center text-center" style={pageStyle}>
        <div>
          <h1 className="text-2xl font-semibold">Workspace unavailable</h1>
          <p className="mt-2 text-muted-foreground">{errorMessage(workspaceQuery.error, "This workspace could not be loaded.")}</p>
          <Button className="mt-5" variant="outline" render={<Link href="/workspaces" />} nativeButton={false}>Back to workspaces</Button>
        </div>
      </section>
    );
  }

  return (
    <section className="mx-auto flex w-full max-w-[1600px] flex-1 flex-col gap-6" style={pageStyle}>
      <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-sm text-muted-foreground">
            <Link href="/dashboard" className="font-medium text-primary hover:underline">Dashboard</Link>
            <span aria-hidden="true">/</span>
            <Link href="/workspaces" className="font-medium text-primary hover:underline">Workspaces</Link>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{workspace.name}</span>
          </nav>
          <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">{workspace.name}</h1>
          <p className="mt-2 text-base text-muted-foreground">Manage workspace access and membership.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" render={<Link href="/workspaces" />} nativeButton={false}><ArrowLeft /> Workspaces</Button>
          {canManage && (
            <>
              <Button onClick={() => { setSearch(""); setUserInputValue(""); setSelectedUser(null); setInviteUsersOpen(false); setInviteError(undefined); setInviteOpen(true); }} disabled={busy}>
                <UserPlus /> Invite member
              </Button>
              <Button variant="destructive" onClick={() => void handleDelete()} disabled={busy}>Delete workspace</Button>
            </>
          )}
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Members</CardTitle>
          <CardDescription>{workspace.members.length} people have access to this workspace.</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-hidden rounded-xl border">
            <Table>
              <TableHeader className="bg-muted/40">
                <TableRow>
                  <TableHead>Name</TableHead>
                  <TableHead>Email</TableHead>
                  <TableHead>Account status</TableHead>
                  {canManage && <TableHead className="w-16" />}
                </TableRow>
              </TableHeader>
              <TableBody>
                {workspace.members.length === 0 ? (
                  <TableRow><TableCell colSpan={canManage ? 4 : 3} className="h-24 text-center text-muted-foreground">No members found.</TableCell></TableRow>
                ) : workspace.members.map((member) => (
                  <TableRow key={member.userId}>
                    <TableCell className="font-medium">{member.name}</TableCell>
                    <TableCell>{member.email}</TableCell>
                    <TableCell>{member.isActive ? "Active" : "Inactive"}</TableCell>
                    {canManage && (
                      <TableCell>
                        <Button variant="ghost" size="icon" aria-label={`Remove ${member.name}`} onClick={() => void handleRemove(member.userId, member.name)} disabled={busy}>
                          <UserRoundX className="size-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <Dialog open={inviteOpen} onOpenChange={setInviteOpen}>
        <DialogContent
          className="sm:max-w-lg"
          onPointerDownCapture={(event) => {
            if (!inviteUserPickerRef.current?.contains(event.target as Node)) {
              setInviteUsersOpen(false);
            }
          }}
        >
          <form onSubmit={handleInvite}>
            <DialogHeader>
              <DialogTitle>Invite workspace member</DialogTitle>
              <DialogDescription>Choose an existing organization user and assign a workspace role.</DialogDescription>
            </DialogHeader>
            <div className="mt-5 grid gap-4">
              <div className="grid gap-2">
                <Label htmlFor="invite-user">Organization user</Label>
                <div ref={inviteUserPickerRef} className="relative">
                  <Input
                    id="invite-user"
                    role="combobox"
                    aria-autocomplete="list"
                    aria-expanded={inviteUsersOpen}
                    aria-controls="invite-user-options"
                    placeholder="Search name or email"
                    value={userInputValue}
                    onClick={() => setInviteUsersOpen(true)}
                    onChange={(event) => {
                      const value = event.target.value;
                      setUserInputValue(value);
                      setSearch(value);
                      setSelectedUser(null);
                      setInviteUsersOpen(true);
                    }}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") setInviteUsersOpen(false);
                    }}
                  />
                  {inviteUsersOpen && (
                    <div id="invite-user-options" role="listbox" aria-label="Organization users" className="absolute z-50 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg">
                      {inviteableUsersQuery.isLoading ? (
                        <p className="px-3 py-2 text-sm text-muted-foreground">Loading users…</p>
                      ) : inviteableUsersQuery.data?.users.length ? (
                        inviteableUsersQuery.data.users.map((candidate) => (
                          <button
                            key={candidate.id}
                            type="button"
                            role="option"
                            aria-selected={selectedUser?.id === candidate.id}
                            className="flex w-full flex-col rounded-md px-3 py-2 text-left text-sm outline-none hover:bg-accent hover:text-accent-foreground focus-visible:bg-accent focus-visible:text-accent-foreground"
                            onMouseDown={(event) => event.preventDefault()}
                            onClick={() => {
                              setSelectedUser(candidate);
                              setUserInputValue(`${candidate.name} · ${candidate.email}`);
                              setSearch("");
                              setInviteUsersOpen(false);
                              setInviteError(undefined);
                            }}
                          >
                            <span className="font-medium">{candidate.name}</span>
                            <span className="text-muted-foreground">{candidate.email}{candidate.isActive ? "" : " · inactive"}</span>
                          </button>
                        ))
                      ) : (
                        <p className="px-3 py-2 text-sm text-muted-foreground">No inviteable users found.</p>
                      )}
                    </div>
                  )}
                </div>
                {inviteableUsersQuery.error && <p role="alert" className="text-sm text-destructive">{errorMessage(inviteableUsersQuery.error, "Could not load users.")}</p>}
                {!inviteableUsersQuery.isLoading && !inviteableUsersQuery.error && inviteableUsersQuery.data?.users.length === 0 && <p className="text-sm text-muted-foreground">No inviteable users found.</p>}
              </div>
              <div className="grid gap-2">
                <Label htmlFor="workspace-role">Workspace role</Label>
                <Select value={membershipRole} onValueChange={(value) => { if (value === "ADMIN" || value === "MEMBER") setMembershipRole(value); }}>
                  <SelectTrigger id="workspace-role" className="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="ADMIN">ADMIN</SelectItem>
                    <SelectItem value="MEMBER">MEMBER</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              {inviteError && <p role="alert" className="text-sm text-destructive">{inviteError}</p>}
            </div>
            <DialogFooter className="mt-6">
              <Button type="button" variant="outline" onClick={() => setInviteOpen(false)}>Cancel</Button>
              <Button type="submit" disabled={!selectedUser || inviteMember.isPending || inviteableUsersQuery.isLoading}>{inviteMember.isPending ? "Inviting…" : "Invite member"}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </section>
  );
}
