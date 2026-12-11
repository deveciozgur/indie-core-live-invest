"use client";

import { useState } from "react";
import {
  closestCenter,
  DndContext,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { ArrowDown, ArrowUp, GripVertical, Mic, Pencil, Plus, Rocket, Trash2 } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { StartupLogo } from "@/components/StartupLogo";
import { formatIC } from "@/lib/format";
import { runAction } from "@/lib/run-action";
import { cn } from "@/lib/utils";
import { deleteStartup, reorderStartups } from "@/server/actions/admin-startups";
import { setActiveStartup } from "@/server/actions/admin-stage";
import { useEventStore } from "@/stores/event-store";
import type { Startup } from "@/types/database";
import { StartupFormDialog } from "./startup-form-dialog";

export function StartupList() {
  const startups = useEventStore((s) => s.startups);
  const activeId = useEventStore((s) => s.config?.active_startup_id ?? null);
  const [editing, setEditing] = useState<{ open: boolean; startup: Startup | null }>({ open: false, startup: null });
  const [deleting, setDeleting] = useState<Startup | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  /** Yeni sırayı iyimser uygula, sunucuya tek atomik çağrıyla yaz; hata → geri al. */
  const commitOrder = async (ids: string[]) => {
    const rollback = useEventStore.getState().reorderOptimistic(ids);
    const ok = await runAction(() => reorderStartups(ids));
    if (ok === undefined) rollback();
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = startups.map((s) => s.id);
    const from = ids.indexOf(String(active.id));
    const to = ids.indexOf(String(over.id));
    if (from === -1 || to === -1) return;
    void commitOrder(arrayMove(ids, from, to));
  };

  const move = (index: number, delta: -1 | 1) => {
    const to = index + delta;
    if (to < 0 || to >= startups.length) return;
    void commitOrder(arrayMove(startups.map((s) => s.id), index, to));
  };

  const putOnStage = async (s: Startup) => {
    const rollback = useEventStore
      .getState()
      .patchConfigOptimistic({ active_startup_id: s.id, stage_mode: "PITCHING" });
    const res = await runAction(() => setActiveStartup(s.id), { success: `${s.name} sahneye alındı` });
    if (res === undefined) rollback();
    else useEventStore.getState().setConfig(res);
  };

  const confirmDelete = async () => {
    const target = deleting;
    setDeleting(null);
    if (!target) return;
    const ok = await runAction(() => deleteStartup(target.id), { success: `${target.name} silindi` });
    if (ok !== undefined) useEventStore.getState().removeStartup(target.id);
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Rocket className="size-5 text-sky-400" /> Girişimler
          <Badge variant="secondary">{startups.length}</Badge>
        </CardTitle>
        <CardAction>
          <Button size="sm" onClick={() => setEditing({ open: true, startup: null })}>
            <Plus /> Yeni girişim
          </Button>
        </CardAction>
      </CardHeader>

      <CardContent>
        {startups.length === 0 ? (
          <p className="py-8 text-center text-sm text-muted-foreground">Henüz girişim yok. İlk girişimi ekleyin.</p>
        ) : (
          <DndContext sensors={sensors} collisionDetection={closestCenter} modifiers={[restrictToVerticalAxis]} onDragEnd={onDragEnd}>
            <SortableContext items={startups.map((s) => s.id)} strategy={verticalListSortingStrategy}>
              <ol className="space-y-2" aria-label="Sunum sırası (sürükleyerek değiştirin)">
                {startups.map((s, i) => (
                  <SortableRow
                    key={s.id}
                    startup={s}
                    index={i}
                    isFirst={i === 0}
                    isLast={i === startups.length - 1}
                    onStage={s.id === activeId}
                    onMove={(d) => move(i, d)}
                    onPutOnStage={() => void putOnStage(s)}
                    onEdit={() => setEditing({ open: true, startup: s })}
                    onDelete={() => setDeleting(s)}
                  />
                ))}
              </ol>
            </SortableContext>
          </DndContext>
        )}
      </CardContent>

      <StartupFormDialog
        open={editing.open}
        startup={editing.startup}
        onOpenChange={(open) => setEditing((e) => ({ ...e, open }))}
      />

      <AlertDialog open={!!deleting} onOpenChange={(o) => !o && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>&quot;{deleting?.name}&quot; silinsin mi?</AlertDialogTitle>
            <AlertDialogDescription>
              {deleting && deleting.total_raised > 0
                ? `Bu girişim ${formatIC(deleting.total_raised)} $IC yatırım aldı; yatırım almış bir girişim silinemez. Silmek için önce Sistem sekmesinden etkinlik verilerini sıfırlayın.`
                : "Girişim listeden kalıcı olarak kaldırılır. Bu işlem geri alınamaz."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Vazgeç</AlertDialogCancel>
            <AlertDialogAction variant="destructive" onClick={() => void confirmDelete()}>
              Sil
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Card>
  );
}

function SortableRow({
  startup,
  index,
  isFirst,
  isLast,
  onStage,
  onMove,
  onPutOnStage,
  onEdit,
  onDelete,
}: {
  startup: Startup;
  index: number;
  isFirst: boolean;
  isLast: boolean;
  onStage: boolean;
  onMove: (delta: -1 | 1) => void;
  onPutOnStage: () => void;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging } = useSortable({
    id: startup.id,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={cn(
        // Telefonda iki satır: [tutamak · sıra · logo · ad] / [işlem butonları]
        "flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border bg-card p-2.5 pr-3 sm:flex-nowrap",
        onStage ? "neon-live border-transparent bg-orange-500/[0.08]" : "border-border hover:border-white/20",
        isDragging && "relative z-10 shadow-2xl shadow-black/60 ring-2 ring-primary",
      )}
    >
      <button
        ref={setActivatorNodeRef}
        type="button"
        className="cursor-grab touch-none rounded-md p-1.5 text-muted-foreground hover:bg-white/5 hover:text-foreground active:cursor-grabbing"
        aria-label={`${startup.name} — sırasını değiştirmek için sürükle`}
        {...attributes}
        {...listeners}
      >
        <GripVertical className="size-4" />
      </button>
      <span className="w-5 text-center text-sm font-bold text-muted-foreground tabular">{index + 1}</span>
      <StartupLogo startup={startup} className="size-10 text-sm" rounded="rounded-lg" />

      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-2 truncate font-display font-semibold">
          {startup.name}
          {onStage && (
            <Badge className="gap-1 bg-gradient-to-r from-orange-500 to-red-500 text-white hover:from-orange-500">
              <span className="size-1.5 animate-pulse rounded-full bg-white" /> SAHNEDE
            </Badge>
          )}
        </p>
        <p className="truncate text-xs text-muted-foreground">{startup.tagline || "—"}</p>
      </div>

      <p className="hidden w-28 text-right text-sm font-semibold tabular sm:block">
        {formatIC(startup.total_raised)} <span className="text-xs text-muted-foreground">$IC</span>
      </p>

      <div className="flex w-full items-center justify-end gap-0.5 border-t border-border/60 pt-1.5 sm:w-auto sm:border-0 sm:pt-0">
        <span className="mr-auto text-xs font-semibold text-muted-foreground tabular sm:hidden">
          {formatIC(startup.total_raised)} $IC
        </span>
        {!onStage && (
          <Button
            size="sm"
            className="mr-1 bg-gradient-to-r from-violet-600 to-purple-600 font-display font-bold tracking-wide text-white shadow-[0_4px_18px_-6px_rgba(124,58,237,0.9)] hover:brightness-110"
            onClick={onPutOnStage}
          >
            <Mic /> <span className="max-sm:inline hidden uppercase md:inline">Sahneye al</span>
          </Button>
        )}
        <IconButton label="Yukarı taşı" disabled={isFirst} onClick={() => onMove(-1)}>
          <ArrowUp />
        </IconButton>
        <IconButton label="Aşağı taşı" disabled={isLast} onClick={() => onMove(1)}>
          <ArrowDown />
        </IconButton>
        <IconButton label="Düzenle" onClick={onEdit}>
          <Pencil />
        </IconButton>
        <IconButton label="Sil" onClick={onDelete} className="hover:bg-destructive/15 hover:text-destructive">
          <Trash2 />
        </IconButton>
      </div>
    </li>
  );
}

function IconButton({
  label,
  className,
  ...props
}: React.ComponentProps<typeof Button> & { label: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <Button size="icon" variant="ghost" aria-label={label} className={cn("size-8", className)} {...props} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  );
}
