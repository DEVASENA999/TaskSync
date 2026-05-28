import { useEffect, useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  useSensor,
  useSensors,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { SortableContext, useSortable, verticalListSortingStrategy, arrayMove } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Plus, Calendar, Trash2 } from "lucide-react";
import { getProjectBoard } from "@/lib/projects.functions";
import { createTask, moveTask, deleteTask, updateTask } from "@/lib/tasks.functions";
import { supabase } from "@/integrations/supabase/client";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Badge } from "@/components/ui/badge";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { toast } from "sonner";
import { cn } from "@/lib/utils";

type Task = {
  id: string;
  project_id: string;
  status_id: string;
  title: string;
  description: string | null;
  priority: "low" | "medium" | "high" | "urgent";
  due_date: string | null;
  assignee_id: string | null;
  position: number;
  created_by: string;
};

type Status = { id: string; project_id: string; name: string; position: number };

const priorityColors: Record<Task["priority"], string> = {
  low: "bg-priority-low/15 text-priority-low border-priority-low/30",
  medium: "bg-priority-medium/15 text-priority-medium border-priority-medium/30",
  high: "bg-priority-high/15 text-priority-high border-priority-high/30",
  urgent: "bg-priority-urgent/15 text-priority-urgent border-priority-urgent/30",
};

export function KanbanBoard({ projectId }: { projectId: string }) {
  const queryClient = useQueryClient();
  const getBoardFn = useServerFn(getProjectBoard);
  const moveFn = useServerFn(moveTask);
  const createFn = useServerFn(createTask);

  const { data, isLoading } = useQuery({
    queryKey: ["board", projectId],
    queryFn: () => getBoardFn({ data: { projectId } }),
  });

  const [presence, setPresence] = useState<Array<{ user_id: string; email: string }>>([]);

  // Realtime subscriptions: tasks changes + statuses + presence
  useEffect(() => {
    const channel = supabase
      .channel(`project:${projectId}`, { config: { presence: { key: crypto.randomUUID() } } })
      .on("postgres_changes", { event: "*", schema: "public", table: "tasks", filter: `project_id=eq.${projectId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["board", projectId] });
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "task_statuses", filter: `project_id=eq.${projectId}` }, () => {
        queryClient.invalidateQueries({ queryKey: ["board", projectId] });
      })
      .on("presence", { event: "sync" }, () => {
        const state = channel.presenceState() as Record<string, Array<{ user_id: string; email: string }>>;
        const users = Object.values(state).flat();
        setPresence(users);
      })
      .subscribe(async (status) => {
        if (status === "SUBSCRIBED") {
          const { data: u } = await supabase.auth.getUser();
          await channel.track({ user_id: u.user?.id, email: u.user?.email });
        }
      });
    return () => { supabase.removeChannel(channel); };
  }, [projectId, queryClient]);

  const sensors = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }));
  const [activeTask, setActiveTask] = useState<Task | null>(null);
  const [localTasks, setLocalTasks] = useState<Task[] | null>(null);

  const tasks = (localTasks ?? (data?.tasks as Task[] | undefined) ?? []);
  const statuses = (data?.statuses as Status[] | undefined) ?? [];

  useEffect(() => { setLocalTasks(null); }, [data]);

  const tasksByStatus = useMemo(() => {
    const map: Record<string, Task[]> = {};
    for (const s of statuses) map[s.id] = [];
    for (const t of tasks) (map[t.status_id] ??= []).push(t);
    for (const id of Object.keys(map)) map[id].sort((a, b) => a.position - b.position);
    return map;
  }, [tasks, statuses]);

  const handleDragStart = (e: DragStartEvent) => {
    const t = tasks.find((x) => x.id === e.active.id);
    if (t) setActiveTask(t);
  };

  const handleDragEnd = async (e: DragEndEvent) => {
    setActiveTask(null);
    const { active, over } = e;
    if (!over) return;
    const activeId = String(active.id);
    const overId = String(over.id);
    const activeTaskObj = tasks.find((t) => t.id === activeId);
    if (!activeTaskObj) return;

    // Determine target status: over.id could be a status column id or a task id
    let targetStatus = statuses.find((s) => s.id === overId)?.id;
    let overTask: Task | undefined;
    if (!targetStatus) {
      overTask = tasks.find((t) => t.id === overId);
      targetStatus = overTask?.status_id;
    }
    if (!targetStatus) return;

    // Compute new position
    const targetList = tasks.filter((t) => t.status_id === targetStatus && t.id !== activeId).sort((a, b) => a.position - b.position);
    let newPos: number;
    if (overTask && overTask.id !== activeId) {
      const idx = targetList.findIndex((t) => t.id === overTask!.id);
      const before = targetList[idx - 1]?.position;
      const after = targetList[idx]?.position;
      if (before == null && after != null) newPos = after - 1;
      else if (after == null && before != null) newPos = before + 1;
      else if (before != null && after != null) newPos = (before + after) / 2;
      else newPos = 0;
    } else {
      newPos = (targetList[targetList.length - 1]?.position ?? -1) + 1;
    }

    // Optimistic update
    const next = tasks.map((t) => t.id === activeId ? { ...t, status_id: targetStatus!, position: newPos } : t);
    setLocalTasks(next);

    try {
      await moveFn({ data: { id: activeId, statusId: targetStatus, position: newPos } });
      queryClient.invalidateQueries({ queryKey: ["board", projectId] });
    } catch (err) {
      toast.error((err as Error).message);
      setLocalTasks(null);
    }
  };

  if (isLoading) {
    return <div className="p-8 text-muted-foreground">Loading board…</div>;
  }

  return (
    <div className="flex flex-col h-full">
      <div className="px-6 pt-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">{data?.project?.name}</h1>
          {data?.project?.description && <p className="text-muted-foreground text-sm mt-1">{data.project.description}</p>}
        </div>
        <PresenceStack users={presence} />
      </div>

      <div className="flex-1 overflow-x-auto px-6 py-6">
        <DndContext sensors={sensors} collisionDetection={closestCorners} onDragStart={handleDragStart} onDragEnd={handleDragEnd}>
          <div className="flex gap-4 min-w-min h-full">
            {statuses.map((s) => (
              <Column
                key={s.id}
                status={s}
                tasks={tasksByStatus[s.id] ?? []}
                onAdd={async (title) => {
                  try {
                    await createFn({ data: { projectId, statusId: s.id, title } });
                    queryClient.invalidateQueries({ queryKey: ["board", projectId] });
                  } catch (e) { toast.error((e as Error).message); }
                }}
              />
            ))}
          </div>
          <DragOverlay>
            {activeTask ? <TaskCard task={activeTask} dragging /> : null}
          </DragOverlay>
        </DndContext>
      </div>
    </div>
  );
}

function PresenceStack({ users }: { users: Array<{ user_id: string; email: string }> }) {
  const unique = Array.from(new Map(users.map((u) => [u.user_id, u])).values()).slice(0, 5);
  return (
    <div className="flex items-center gap-2">
      <span className="text-xs text-muted-foreground">{unique.length} online</span>
      <div className="flex -space-x-2">
        {unique.map((u) => (
          <Avatar key={u.user_id} className="size-8 border-2 border-background">
            <AvatarFallback className="text-xs">{u.email?.charAt(0).toUpperCase()}</AvatarFallback>
          </Avatar>
        ))}
      </div>
    </div>
  );
}

function Column({ status, tasks, onAdd }: { status: Status; tasks: Task[]; onAdd: (title: string) => void }) {
  const { setNodeRef, isOver } = useSortableColumn(status.id);
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");

  const submit = () => {
    if (!title.trim()) return;
    onAdd(title.trim());
    setTitle(""); setAdding(false);
  };

  return (
    <div
      ref={setNodeRef}
      className={cn(
        "w-72 shrink-0 flex flex-col rounded-xl bg-muted/40 border border-border",
        isOver && "ring-2 ring-primary/50",
      )}
    >
      <div className="px-3 py-2.5 flex items-center justify-between border-b border-border">
        <div className="flex items-center gap-2">
          <span className="font-medium text-sm">{status.name}</span>
          <Badge variant="secondary" className="h-5 text-xs">{tasks.length}</Badge>
        </div>
      </div>
      <SortableContext items={tasks.map((t) => t.id)} strategy={verticalListSortingStrategy}>
        <div className="flex-1 overflow-y-auto p-2 space-y-2 min-h-[60px]">
          {tasks.map((t) => <SortableTask key={t.id} task={t} />)}
        </div>
      </SortableContext>
      <div className="p-2 border-t border-border">
        {adding ? (
          <div className="space-y-2">
            <Textarea
              autoFocus
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Task title"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); submit(); } }}
            />
            <div className="flex gap-2">
              <Button size="sm" onClick={submit}>Add</Button>
              <Button size="sm" variant="ghost" onClick={() => { setAdding(false); setTitle(""); }}>Cancel</Button>
            </div>
          </div>
        ) : (
          <Button variant="ghost" size="sm" className="w-full justify-start text-muted-foreground" onClick={() => setAdding(true)}>
            <Plus className="size-4 mr-2" /> Add task
          </Button>
        )}
      </div>
    </div>
  );
}

// useDroppable for column body; combine with sortable items
import { useDroppable } from "@dnd-kit/core";
function useSortableColumn(id: string) {
  return useDroppable({ id });
}

function SortableTask({ task }: { task: Task }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: task.id });
  const style = { transform: CSS.Transform.toString(transform), transition, opacity: isDragging ? 0.4 : 1 };
  return (
    <div ref={setNodeRef} style={style} {...attributes} {...listeners}>
      <TaskCard task={task} />
    </div>
  );
}

function TaskCard({ task, dragging }: { task: Task; dragging?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <div
          className={cn(
            "rounded-lg border border-border bg-card p-3 text-sm cursor-pointer hover:border-primary/40 transition-colors shadow-sm",
            dragging && "rotate-2 shadow-lg",
          )}
          onClick={(e) => { e.stopPropagation(); setOpen(true); }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium leading-snug">{task.title}</p>
          </div>
          <div className="mt-2 flex items-center gap-2">
            <Badge variant="outline" className={cn("text-xs capitalize border", priorityColors[task.priority])}>
              {task.priority}
            </Badge>
            {task.due_date && (
              <span className="text-xs text-muted-foreground inline-flex items-center gap-1">
                <Calendar className="size-3" />
                {new Date(task.due_date).toLocaleDateString()}
              </span>
            )}
          </div>
        </div>
      </DialogTrigger>
      <TaskDetail task={task} onClose={() => setOpen(false)} />
    </Dialog>
  );
}

function TaskDetail({ task, onClose }: { task: Task; onClose: () => void }) {
  const queryClient = useQueryClient();
  const updateFn = useServerFn(updateTask);
  const deleteFn = useServerFn(deleteTask);
  const [title, setTitle] = useState(task.title);
  const [desc, setDesc] = useState(task.description ?? "");
  const [priority, setPriority] = useState(task.priority);
  const [dueDate, setDueDate] = useState(task.due_date ? task.due_date.slice(0, 10) : "");

  const save = async () => {
    try {
      await updateFn({
        data: {
          id: task.id,
          title: title.trim(),
          description: desc.trim() || null,
          priority,
          due_date: dueDate ? new Date(dueDate).toISOString() : null,
        },
      });
      queryClient.invalidateQueries({ queryKey: ["board", task.project_id] });
      toast.success("Saved");
      onClose();
    } catch (e) { toast.error((e as Error).message); }
  };

  const remove = async () => {
    try {
      await deleteFn({ data: { id: task.id } });
      queryClient.invalidateQueries({ queryKey: ["board", task.project_id] });
      toast.success("Deleted");
      onClose();
    } catch (e) { toast.error((e as Error).message); }
  };

  return (
    <DialogContent className="max-w-lg">
      <DialogHeader><DialogTitle>Task</DialogTitle></DialogHeader>
      <div className="space-y-3">
        <div>
          <Label>Title</Label>
          <Input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={200} />
        </div>
        <div>
          <Label>Description</Label>
          <Textarea value={desc} onChange={(e) => setDesc(e.target.value)} maxLength={2000} rows={4} />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <Label>Priority</Label>
            <Select value={priority} onValueChange={(v) => setPriority(v as Task["priority"])}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
                <SelectItem value="urgent">Urgent</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div>
            <Label>Due date</Label>
            <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
          </div>
        </div>
      </div>
      <DialogFooter className="gap-2">
        <Button variant="destructive" size="sm" onClick={remove}><Trash2 className="size-4 mr-2" /> Delete</Button>
        <Button onClick={save}>Save</Button>
      </DialogFooter>
    </DialogContent>
  );
}
