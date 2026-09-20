"use client";

import { FileText } from "lucide-react";
import { cn } from "@/lib/utils";
import type { TaskWithRelations } from "@/lib/queries";
import { TaskPane } from "@/components/task/task-modal";

export function PlanningView({
  listId,
  tasks,
  selectedId,
  onSelect,
}: {
  listId: string;
  tasks: TaskWithRelations[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const items = [...tasks].sort((a, b) => a.position - b.position);

  return (
    <div className="flex min-h-0 flex-1">
      {items.length > 1 && (
        <nav className="w-52 shrink-0 overflow-y-auto border-r border-cu-border">
          {items.map((doc) => (
            <button
              key={doc.id}
              type="button"
              onClick={() => onSelect(doc.id)}
              className={cn(
                "flex w-full items-center gap-2 px-3 py-2.5 text-left text-[13px]",
                doc.id === selectedId
                  ? "bg-cu-purple-light font-medium text-cu-text"
                  : "text-cu-text-secondary hover:bg-cu-hover hover:text-cu-text",
              )}
            >
              <FileText className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{doc.name}</span>
            </button>
          ))}
        </nav>
      )}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        <TaskPane
          key={selectedId}
          taskId={selectedId}
          listId={listId}
          variant="full"
          closeMode="none"
          embedded
          onOpenTask={() => {}}
        />
      </div>
    </div>
  );
}
