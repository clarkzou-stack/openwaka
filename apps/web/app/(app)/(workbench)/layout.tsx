import { WorkbenchState } from "@/components/workbench-state";

/** The root layout owns the shell. This team access check replaces only the page while loading, keeping the sidebar mounted. */
export default function WorkbenchLayout({ children }: { children: React.ReactNode }) {
  return <WorkbenchState>{children}</WorkbenchState>;
}
