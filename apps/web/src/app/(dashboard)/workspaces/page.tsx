import type { Metadata } from "next";
import { WorkspaceListView } from "./components/workspace-list-view";

export const metadata: Metadata = { title: "Workspaces" };

export default function WorkspacesPage() {
  return <WorkspaceListView />;
}
