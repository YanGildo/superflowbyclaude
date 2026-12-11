import { useState } from "react";
import type { Task, TaskStatus } from "@/integrations/supabase/types";
import { TASK_STATUS, TASK_STATUSES } from "@/lib/labels";
import { isTouchDevice, touchDragProps, useTouchDrop } from "@/lib/touchDrag";
import { cn } from "@/lib/utils";
import { TaskRow, type TaskLookups } from "./TaskRow";

/** Quadro por status. Arraste um cartão para outra coluna para mudar o status. */
export function TaskKanban({
  tasks, lookups, onOpen, onToggleDone, onToggleImportant, onMove,
}: {
  tasks: Task[];
  lookups: TaskLookups;
  onOpen: (t: Task) => void;
  onToggleDone: (t: Task) => void;
  onToggleImportant: (t: Task) => void;
  onMove: (t: Task, status: TaskStatus) => void;
}) {
  const [dragId, setDragId] = useState<string | null>(null);
  const [over, setOver] = useState<TaskStatus | null>(null);
  const drop = (id: string | null, status: TaskStatus) => {
    const t = tasks.find((x) => x.id === id);
    if (t && t.status !== status) onMove(t, status);
    setDragId(null); setOver(null);
  };

  return (
    // Celular: colunas lado a lado com rolagem lateral; computador: grade.
    <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto overscroll-x-contain px-4 pb-2 md:mx-0 md:grid md:grid-cols-2 md:overflow-visible md:px-0 md:pb-0 xl:grid-cols-4">
      {TASK_STATUSES.map((status) => (
        <Column key={status} status={status} tasks={tasks.filter((t) => t.status === status)} over={over === status} dragId={dragId}
          setOver={(on) => setOver(on ? status : null)} setDragId={setDragId} onDrop={(id) => drop(id ?? dragId, status)}
          lookups={lookups} onOpen={onOpen} onToggleDone={onToggleDone} onToggleImportant={onToggleImportant} />
      ))}
    </div>
  );
}

function Column({ status, tasks, over, dragId, setOver, setDragId, onDrop, lookups, onOpen, onToggleDone, onToggleImportant }: {
  status: TaskStatus; tasks: Task[]; over: boolean; dragId: string | null;
  setOver: (on: boolean) => void; setDragId: (id: string | null) => void; onDrop: (id: string | null) => void;
  lookups: TaskLookups; onOpen: (t: Task) => void; onToggleDone: (t: Task) => void; onToggleImportant: (t: Task) => void;
}) {
  const ref = useTouchDrop<HTMLDivElement>("task", (id) => onDrop(id), setOver);
  return (
    <div
      ref={ref}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }}
      onDragLeave={() => setOver(false)}
      onDrop={() => onDrop(null)}
      className={cn("flex min-h-[200px] w-[82vw] max-w-[340px] shrink-0 snap-start flex-col gap-2 rounded-xl border bg-muted/40 p-2 transition-colors md:w-auto md:max-w-none",
        over && "border-primary/50 bg-primary/5")}
      aria-label={`Coluna ${TASK_STATUS[status].label}`}
    >
      <div className="flex items-center justify-between px-1.5 py-1">
        <span className={cn("rounded-full px-2 py-0.5 text-[11px] font-semibold", TASK_STATUS[status].className)}>
          {TASK_STATUS[status].label}
        </span>
        <span className="text-xs text-muted-foreground">{tasks.length}</span>
      </div>
      {tasks.map((t) => <Card key={t.id} t={t} dragging={dragId === t.id} setDragId={setDragId}
        lookups={lookups} onOpen={onOpen} onToggleDone={onToggleDone} onToggleImportant={onToggleImportant} />)}
      {tasks.length === 0 && <p className="px-2 py-6 text-center text-xs text-muted-foreground">Arraste tarefas para cá</p>}
    </div>
  );
}

function Card({ t, dragging, setDragId, lookups, onOpen, onToggleDone, onToggleImportant }: {
  t: Task; dragging: boolean; setDragId: (id: string | null) => void;
  lookups: TaskLookups; onOpen: (t: Task) => void; onToggleDone: (t: Task) => void; onToggleImportant: (t: Task) => void;
}) {
  const touch = touchDragProps("task", t.id);
  return (
    <div draggable={!isTouchDevice()} onDragStart={() => setDragId(t.id)} onDragEnd={() => setDragId(null)}
      onTouchStart={touch.onTouchStart} onContextMenu={touch.onContextMenu} style={touch.style}
      className={cn(touch.className, dragging && "opacity-50")}>
      <TaskRow wrap task={t} lookups={lookups} onOpen={() => onOpen(t)}
        onToggleDone={() => onToggleDone(t)} onToggleImportant={() => onToggleImportant(t)} />
    </div>
  );
}
