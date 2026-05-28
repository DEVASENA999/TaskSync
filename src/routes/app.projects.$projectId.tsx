import { createFileRoute } from "@tanstack/react-router";
import { KanbanBoard } from "@/components/kanban-board";

export const Route = createFileRoute("/app/projects/$projectId")({
  head: () => ({ meta: [{ title: "Board — TaskSync" }] }),
  component: ProjectBoard,
});

function ProjectBoard() {
  const { projectId } = Route.useParams();
  return (
    <div className="h-[calc(100vh-3.5rem)]">
      <KanbanBoard projectId={projectId} />
    </div>
  );
}
