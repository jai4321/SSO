export type WorkspaceMemberRole = "ADMIN" | "MEMBER";

export interface Workspace {
  id: string;
  organizationId: string;
  createdBy: string;
  createdByName: string | null;
  name: string;
  createdAt: string;
  deletedAt: string | null;
  membershipRole: WorkspaceMemberRole | null;
}

export interface WorkspaceMember {
  userId: string;
  name: string;
  email: string;
  isActive: boolean;
  membershipRole: WorkspaceMemberRole;
  invitedBy: string;
  createdAt: string;
}

export interface WorkspaceDetail extends Workspace {
  members: WorkspaceMember[];
}

export interface InviteableWorkspaceUser {
  id: string;
  name: string;
  email: string;
  isActive: boolean;
}
