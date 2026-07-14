import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { toast, Toaster } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Bell,
  BellOff,
  Pencil,
  Plus,
  Trash2,
  Clock,
  CheckCircle2,
  Loader2,
  LogOut,
  Moon,
  Sun,
  Volume2,
  VolumeX,
} from "lucide-react";
import type { Session } from "@supabase/supabase-js";
import logoUrl from "@/assets/logo.png";
import { supabase } from "@/lib/supabase";
import { AuthScreen } from "@/components/auth-screen";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Planner-Todo — Plan it. Do it. Done." },
      {
        name: "description",
        content:
          "Editable planner & to-do boards with pop-up reminders at the exact IST time you set. Light & dark gradient theme.",
      },
      { property: "og:title", content: "Planner-Todo" },
      {
        property: "og:description",
        content: "Editable boards with pop-up reminders at exact IST times.",
      },
    ],
  }),
  component: Index,
});

/* ---------------- Types & board schema ---------------- */

type Row = {
  id: string;
  boardId: string;
  columnId: string;
  values: Record<string, string>;
  remindAtMs: number | null;
  remindAtIST: string;
  done: boolean;
  notified: boolean;
  createdAt: number;
  sound: boolean; // per-task sound preference
};

type FieldDef = {
  key: string;
  label: string;
  type?: "text" | "textarea" | "select";
  options?: string[];
};
type ColumnDef = { id: string; label: string; accent: string };
type BoardDef = {
  id: string;
  title: string;
  subtitle: string;
  columns: ColumnDef[];
  fields: FieldDef[];
  columnFields?: Record<string, FieldDef[]>;
};

const BUSINESS_FUNCTIONS = [
  "Sales and Marketing",
  "Manufacturing",
  "Service",
  "Project",
  "Finance",
  "IT",
  "Legal",
  "HR",
] as const;

const BOARDS: BoardDef[] = [
  {
    id: "dashboard",
    title: "Dashboard",
    subtitle: "Snapshot across every board",
    columns: [{ id: "overview", label: "Overview", accent: "from-indigo-400 to-fuchsia-500" }],
    fields: [],
  },
  {
    id: "objectives",
    title: "2026 Objectives",
    subtitle: "Strategic goals split across product lines",
    columns: [
      { id: "evamp", label: "EVamp", accent: "from-indigo-400 to-indigo-600" },
      { id: "mobilane", label: "MobiLane", accent: "from-fuchsia-400 to-fuchsia-600" },
    ],
    fields: [
      { key: "title", label: "Objective" },
      { key: "detail", label: "Details", type: "textarea" },
    ],
  },
  {
    id: "opportunities",
    title: "Opportunities Pipeline",
    subtitle: "Track deals by value, stage and owner",
    columns: [
      { id: "pipeline", label: "Opportunities", accent: "from-rose-400 to-rose-600" },
    ],
    fields: [
      { key: "title", label: "Opportunity" },
      { key: "value", label: "Value" },
      { key: "stage", label: "Stage" },
      { key: "owner", label: "Owner" },
    ],
  },
  {
    id: "ideas",
    title: "Top Ideas",
    subtitle: "Capture bold ideas — add reminders to revisit them",
    columns: [
      { id: "ideas", label: "Ideas", accent: "from-amber-400 to-orange-500" },
    ],
    fields: [
      { key: "title", label: "Idea" },
      { key: "detail", label: "Description", type: "textarea" },
    ],
  },
  {
    id: "departments",
    title: "Departments",
    subtitle: "Active items by function",
    columns: [
      { id: "projects", label: "Projects", accent: "from-emerald-400 to-emerald-600" },
      { id: "service", label: "Service", accent: "from-sky-400 to-sky-600" },
      { id: "mfg", label: "Manufacturing", accent: "from-amber-400 to-amber-600" },
      { id: "operations", label: "Operations", accent: "from-violet-400 to-violet-600" },
    ],
    fields: [
      { key: "title", label: "Item" },
      { key: "detail", label: "Notes", type: "textarea" },
    ],
  },
  {
    id: "weekly",
    title: "Weekly Sync",
    subtitle: "Priorities, execution and the leadership scoreboard",
    columns: [
      { id: "priorities", label: "Weekly Priorities", accent: "from-indigo-400 to-indigo-600" },
      { id: "execution", label: "Execution", accent: "from-teal-400 to-teal-600" },
      { id: "scoreboard", label: "Leadership Scoreboard", accent: "from-fuchsia-400 to-fuchsia-600" },
    ],
    fields: [
      { key: "title", label: "Business Function", type: "select", options: [...BUSINESS_FUNCTIONS] },
      { key: "detail", label: "Notes", type: "textarea" },
    ],
    columnFields: {
      priorities: [
        { key: "title", label: "Business Function", type: "select", options: [...BUSINESS_FUNCTIONS] },
        { key: "detail", label: "Notes", type: "textarea" },
      ],
      execution: [
        { key: "title", label: "Business Function", type: "select", options: [...BUSINESS_FUNCTIONS] },
        { key: "detail", label: "Notes", type: "textarea" },
      ],
    },
  },
];

function fieldsFor(board: BoardDef, columnId: string): FieldDef[] {
  return board.columnFields?.[columnId] ?? board.fields;
}


/* ---------------- IST helpers ---------------- */

const IST_OFFSET_MIN = 5 * 60 + 30;

function istInputToEpochMs(local: string): number | null {
  if (!local) return null;
  const m = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(local);
  if (!m) return null;
  const [, y, mo, d, h, mi] = m;
  return Date.UTC(+y, +mo - 1, +d, +h, +mi) - IST_OFFSET_MIN * 60_000;
}

function nowISTInputValue(offsetMinutes = 5): string {
  const nowUtc = Date.now() + offsetMinutes * 60_000;
  const ist = new Date(nowUtc + IST_OFFSET_MIN * 60_000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(
    ist.getUTCDate(),
  )}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
}

function formatIST(ms: number): string {
  return (
    new Date(ms).toLocaleString("en-IN", {
      timeZone: "Asia/Kolkata",
      weekday: "short",
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
      hour12: true,
    }) + " IST"
  );
}

/* ---------------- Storage (Supabase `tasks` table) ---------------- */

const LEGACY_STORAGE_KEY = "leadership-planner:v2";
const THEME_KEY = "planner-todo:theme";
const SOUND_KEY = "planner-todo:sound";

// Shape of a row in the Supabase `tasks` table (snake_case columns).
type TaskDbRow = {
  id: string;
  board_id: string;
  column_id: string;
  values: Record<string, string>;
  remind_at_ms: number | null;
  remind_at_ist: string;
  done: boolean;
  notified: boolean;
  created_at: number;
  sound: boolean;
};

function dbToRow(d: TaskDbRow): Row {
  return {
    id: d.id,
    boardId: d.board_id,
    columnId: d.column_id,
    values: d.values ?? {},
    remindAtMs: d.remind_at_ms === null ? null : Number(d.remind_at_ms),
    remindAtIST: d.remind_at_ist ?? "",
    done: d.done,
    notified: d.notified,
    createdAt: Number(d.created_at),
    sound: d.sound !== false,
  };
}

function rowToDb(r: Row): TaskDbRow {
  return {
    id: r.id,
    board_id: r.boardId,
    column_id: r.columnId,
    values: r.values,
    remind_at_ms: r.remindAtMs,
    remind_at_ist: r.remindAtIST,
    done: r.done,
    notified: r.notified,
    created_at: r.createdAt,
    sound: r.sound,
  };
}

// Pre-Supabase versions of this app stored rows in localStorage. If the
// account has no rows yet but this browser does, push them up once.
function loadLegacyLocalRows(): Row[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = localStorage.getItem(LEGACY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Row[];
    return parsed.map((r) => ({ ...r, sound: r.sound !== false }));
  } catch {
    return [];
  }
}

/* ---------------- WebAudio beep (louder than base64 wav) ---------------- */

function playBeep() {
  try {
    const Ctx =
      (window as unknown as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext })
        .AudioContext ||
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const play = (freq: number, start: number, dur: number) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = "sine";
      o.frequency.value = freq;
      o.connect(g);
      g.connect(ctx.destination);
      const t0 = ctx.currentTime + start;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      o.start(t0);
      o.stop(t0 + dur + 0.02);
    };
    play(880, 0, 0.25);
    play(1174, 0.28, 0.25);
    play(880, 0.58, 0.3);
    setTimeout(() => ctx.close().catch(() => {}), 1500);
  } catch {}
}

/* ---------------- Component ---------------- */

function Index() {
  const [rows, setRows] = useState<Row[]>([]);
  const [session, setSession] = useState<Session | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeBoardId, setActiveBoardId] = useState<string>(BOARDS[0].id);

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editing, setEditing] = useState<Row | null>(null);
  const [draftBoardId, setDraftBoardId] = useState(BOARDS[0].id);
  const [draftColumnId, setDraftColumnId] = useState(BOARDS[0].columns[0].id);
  const [draftValues, setDraftValues] = useState<Record<string, string>>({});
  const [draftRemindIST, setDraftRemindIST] = useState<string>("");
  const [draftSound, setDraftSound] = useState<boolean>(true);

  const [alarm, setAlarm] = useState<Row | null>(null);
  const [alarmSoundOn, setAlarmSoundOn] = useState<boolean>(true);
  const alarmLoopRef = useRef<number | null>(null);

  // theme + global sound
  const [theme, setTheme] = useState<"light" | "dark">("light");
  const [soundGlobal, setSoundGlobal] = useState<boolean>(true);

  useEffect(() => {
    if ("Notification" in window && Notification.permission === "default") {
      Notification.requestPermission().catch(() => {});
    }
    const t = (localStorage.getItem(THEME_KEY) as "light" | "dark" | null) ?? "light";
    setTheme(t);
    const s = localStorage.getItem(SOUND_KEY);
    setSoundGlobal(s === null ? true : s === "1");
  }, []);

  // Track the Supabase auth session
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }
    supabase.auth.getSession().then(({ data }) => {
      setSession(data.session);
      setAuthReady(true);
    });
    const { data: sub } = supabase.auth.onAuthStateChange((_event, s) => {
      setSession(s);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const userId = session?.user.id ?? null;

  // Persist helpers — local state is updated by the caller for instant UI,
  // these write through to Supabase in the background.
  const persistUpsert = (toSave: Row[]) => {
    if (!supabase || toSave.length === 0) return;
    supabase
      .from("tasks")
      .upsert(toSave.map(rowToDb))
      .then(({ error }) => {
        if (error) toast.error(`Sync failed: ${error.message}`);
      });
  };
  const persistDelete = (id: string) => {
    if (!supabase) return;
    supabase
      .from("tasks")
      .delete()
      .eq("id", id)
      .then(({ error }) => {
        if (error) toast.error(`Delete failed: ${error.message}`);
      });
  };

  // Load rows for the signed-in user (and migrate old localStorage data once)
  useEffect(() => {
    if (!supabase || !userId) {
      setRows([]);
      return;
    }
    let cancelled = false;
    const client = supabase;
    (async () => {
      const { data, error } = await client
        .from("tasks")
        .select("*")
        .order("created_at", { ascending: false });
      if (cancelled) return;
      if (error) {
        toast.error(`Could not load tasks: ${error.message}`);
        return;
      }
      let loaded = (data ?? []).map((d) => dbToRow(d as TaskDbRow));
      if (loaded.length === 0) {
        const legacy = loadLegacyLocalRows();
        if (legacy.length > 0) {
          const { error: migrateError } = await client
            .from("tasks")
            .upsert(legacy.map(rowToDb));
          if (cancelled) return;
          if (!migrateError) {
            loaded = legacy;
            toast.success("Imported tasks saved on this device into your account");
          }
        }
      }
      setRows(loaded);
    })();
    return () => {
      cancelled = true;
    };
  }, [userId]);

  // Realtime: apply changes made on other devices without a refresh
  useEffect(() => {
    if (!supabase || !userId) return;
    const client = supabase;
    const channel = client
      .channel(`tasks-sync-${userId}`)
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "tasks", filter: `user_id=eq.${userId}` },
        (payload) => {
          if (payload.eventType === "DELETE") {
            const deletedId = (payload.old as { id?: string }).id;
            if (deletedId) setRows((prev) => prev.filter((r) => r.id !== deletedId));
            return;
          }
          const incoming = dbToRow(payload.new as TaskDbRow);
          setRows((prev) => {
            const idx = prev.findIndex((r) => r.id === incoming.id);
            if (idx === -1) return [incoming, ...prev];
            const next = [...prev];
            next[idx] = incoming;
            return next;
          });
        },
      )
      .subscribe();
    return () => {
      client.removeChannel(channel);
    };
  }, [userId]);
  useEffect(() => {
    localStorage.setItem(THEME_KEY, theme);
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);
  useEffect(() => {
    localStorage.setItem(SOUND_KEY, soundGlobal ? "1" : "0");
  }, [soundGlobal]);

  // Precise reminder ticker
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const tick = () => {
      const now = Date.now();
      if (now - last >= 500) {
        last = now;
        setRows((prev) => {
          let fired: Row | null = null;
          let changed = false;
          const changedRows: Row[] = [];
          const next = prev.map((r) => {
            if (
              !r.done &&
              !r.notified &&
              r.remindAtMs !== null &&
              r.remindAtMs <= now
            ) {
              changed = true;
              const updated = { ...r, notified: true };
              changedRows.push(updated);
              if (!fired) fired = updated;
              return updated;
            }
            return r;
          });
          if (changed) {
            queueMicrotask(() => persistUpsert(changedRows));
          }
          if (fired) {
            const f = fired as Row;
            setAlarm(f);
            setAlarmSoundOn(soundGlobal && f.sound !== false);
            const title = f.values.title || "Reminder";
            toast(`⏰ ${title}`, {
              description: formatIST(f.remindAtMs!),
              duration: 8000,
            });
            try {
              if (
                "Notification" in window &&
                Notification.permission === "granted"
              ) {
                new Notification("⏰ " + title, {
                  body: formatIST(f.remindAtMs!),
                  silent: !(soundGlobal && f.sound !== false),
                });
              }
            } catch {}
          }
          return changed ? next : prev;
        });
      }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [soundGlobal]);

  // Loop beep while alarm is open and sound is on
  useEffect(() => {
    if (alarm && alarmSoundOn) {
      playBeep();
      const id = window.setInterval(playBeep, 1400);
      alarmLoopRef.current = id;
      return () => {
        window.clearInterval(id);
        alarmLoopRef.current = null;
      };
    }
    if (alarmLoopRef.current) {
      window.clearInterval(alarmLoopRef.current);
      alarmLoopRef.current = null;
    }
  }, [alarm, alarmSoundOn]);

  const activeBoard = BOARDS.find((b) => b.id === activeBoardId)!;

  const rowsByColumn = useMemo(() => {
    const map: Record<string, Row[]> = {};
    for (const c of activeBoard.columns) map[c.id] = [];
    for (const r of rows) {
      if (r.boardId === activeBoard.id && map[r.columnId]) {
        map[r.columnId].push(r);
      }
    }
    for (const c of activeBoard.columns) {
      map[c.id].sort((a, b) => {
        if (a.done !== b.done) return a.done ? 1 : -1;
        const ta = a.remindAtMs ?? Infinity;
        const tb = b.remindAtMs ?? Infinity;
        if (ta !== tb) return ta - tb;
        return a.createdAt - b.createdAt;
      });
    }
    return map;
  }, [rows, activeBoard]);

  const openNew = (boardId: string, columnId: string) => {
    setEditing(null);
    setDraftBoardId(boardId);
    setDraftColumnId(columnId);
    setDraftValues({});
    setDraftRemindIST(nowISTInputValue(5));
    setDraftSound(true);
    setDialogOpen(true);
  };

  const openEdit = (r: Row) => {
    setEditing(r);
    setDraftBoardId(r.boardId);
    setDraftColumnId(r.columnId);
    setDraftValues(r.values);
    setDraftRemindIST(r.remindAtIST || "");
    setDraftSound(r.sound !== false);
    setDialogOpen(true);
  };

  const draftBoard = BOARDS.find((b) => b.id === draftBoardId)!;

  const submit = () => {
    const activeFields = fieldsFor(draftBoard, draftColumnId);
    const titleField = activeFields[0]?.key ?? "title";
    if (!draftValues[titleField]?.trim()) {
      toast.error(`Please enter ${activeFields[0]?.label ?? "title"}`);
      return;
    }

    const ms = istInputToEpochMs(draftRemindIST);
    if (draftRemindIST && ms === null) {
      toast.error("Invalid reminder time");
      return;
    }

    if (editing) {
      const current = rows.find((r) => r.id === editing.id) ?? editing;
      const updated: Row = {
        ...current,
        boardId: draftBoardId,
        columnId: draftColumnId,
        values: { ...draftValues },
        remindAtIST: draftRemindIST,
        remindAtMs: ms,
        sound: draftSound,
        notified: ms !== null && ms > Date.now() ? false : current.notified,
      };
      setRows((prev) => prev.map((r) => (r.id === updated.id ? updated : r)));
      persistUpsert([updated]);
      toast.success("Updated");
    } else {
      const row: Row = {
        id: crypto.randomUUID(),
        boardId: draftBoardId,
        columnId: draftColumnId,
        values: { ...draftValues },
        remindAtIST: draftRemindIST,
        remindAtMs: ms,
        done: false,
        notified: false,
        createdAt: Date.now(),
        sound: draftSound,
      };
      setRows((prev) => [row, ...prev]);
      persistUpsert([row]);
      toast.success("Added");
    }
    setDialogOpen(false);
  };

  const toggleDone = (id: string) => {
    const target = rows.find((r) => r.id === id);
    setRows((p) => p.map((r) => (r.id === id ? { ...r, done: !r.done } : r)));
    if (target) persistUpsert([{ ...target, done: !target.done }]);
  };
  const remove = (id: string) => {
    setRows((p) => p.filter((r) => r.id !== id));
    persistDelete(id);
    toast("Deleted");
  };

  const totalPending = rows.filter((r) => !r.done).length;
  const totalUpcoming = rows.filter(
    (r) => !r.done && r.remindAtMs !== null && r.remindAtMs > Date.now(),
  ).length;

  const isDark = theme === "dark";

  return (
    <div
      className="min-h-screen w-full transition-colors"
      style={{
        background: isDark
          ? "radial-gradient(1200px 600px at 15% 10%, rgba(120, 60, 200, 0.35), transparent 60%), radial-gradient(900px 500px at 90% 20%, rgba(80, 40, 180, 0.35), transparent 60%), linear-gradient(135deg, #0b0820 0%, #16123a 50%, #241150 100%)"
          : "radial-gradient(900px 500px at 10% 0%, rgba(180, 150, 255, 0.35), transparent 60%), radial-gradient(700px 400px at 100% 20%, rgba(255, 180, 220, 0.35), transparent 60%), linear-gradient(135deg, #eef4ff 0%, #f6ecff 45%, #fff1f6 100%)",
        color: isDark ? "#e9e6ff" : "#0f172a",
      }}
    >
      <Toaster
        position="top-right"
        richColors
        closeButton
        theme={isDark ? "dark" : "light"}
      />

      {!supabase ? (
        <div className="flex min-h-screen items-center justify-center px-4">
          <div
            className={`max-w-md rounded-2xl p-6 text-center shadow-lg ring-1 backdrop-blur ${
              isDark ? "bg-white/5 ring-white/10" : "bg-white/80 ring-white"
            }`}
          >
            <h1 className={`text-xl font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
              Supabase is not configured
            </h1>
            <p className={`mt-2 text-sm ${isDark ? "text-indigo-200/80" : "text-slate-600"}`}>
              Add <code>VITE_SUPABASE_URL</code> and <code>VITE_SUPABASE_ANON_KEY</code> to{" "}
              <code>.env.local</code> and restart the dev server.
            </p>
          </div>
        </div>
      ) : !authReady ? (
        <div className="flex min-h-screen items-center justify-center">
          <Loader2 className={`h-8 w-8 animate-spin ${isDark ? "text-white" : "text-indigo-600"}`} />
        </div>
      ) : !session ? (
        <AuthScreen isDark={isDark} />
      ) : (
        <>
      <div className="mx-auto max-w-7xl px-4 py-8 sm:py-12">
        {/* Header */}
        <header className="mb-8 flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-4">
            <div
              className={`flex h-14 w-14 items-center justify-center rounded-2xl shadow-lg ring-1 ${
                isDark
                  ? "bg-white/10 ring-white/20 backdrop-blur"
                  : "bg-white ring-white"
              }`}
            >
              <img src={logoUrl} alt="Planner-Todo logo" className="h-11 w-11 object-contain" />
            </div>
            <div>
              <div
                className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium shadow-sm ring-1 backdrop-blur ${
                  isDark
                    ? "bg-white/10 text-fuchsia-200 ring-white/10"
                    : "bg-white/60 text-indigo-700 ring-indigo-100"
                }`}
              >
                <Bell className="h-3.5 w-3.5" /> Planner-Todo
              </div>
              <h1
                className={`mt-2 text-3xl font-bold tracking-tight sm:text-4xl ${
                  isDark ? "text-white" : "text-slate-900"
                }`}
              >
                Plan it. Do it. <span className="bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 bg-clip-text text-transparent">Done.</span>
              </h1>
              <p className={`mt-1 text-sm sm:text-base ${isDark ? "text-indigo-200/80" : "text-slate-600"}`}>
                Editable boards with pop-up reminders at the exact IST time you set.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <StatPill label="Pending" value={totalPending} dark={isDark} />
            <StatPill label="Upcoming" value={totalUpcoming} dark={isDark} />
            <LiveClock />
            <button
              onClick={() => setSoundGlobal((v) => !v)}
              title={soundGlobal ? "Mute reminder sounds" : "Enable reminder sounds"}
              className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 backdrop-blur transition ${
                isDark
                  ? "bg-white/10 text-white ring-white/10 hover:bg-white/20"
                  : "bg-white/70 text-slate-700 ring-slate-200 hover:bg-white"
              }`}
            >
              {soundGlobal ? <Volume2 className="h-5 w-5" /> : <VolumeX className="h-5 w-5" />}
            </button>
            <button
              onClick={() => setTheme(isDark ? "light" : "dark")}
              title="Toggle theme"
              className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 backdrop-blur transition ${
                isDark
                  ? "bg-white/10 text-yellow-200 ring-white/10 hover:bg-white/20"
                  : "bg-white/70 text-indigo-700 ring-slate-200 hover:bg-white"
              }`}
            >
              {isDark ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
            </button>
            <button
              onClick={() => {
                supabase?.auth.signOut();
              }}
              title={`Sign out${session?.user.email ? ` (${session.user.email})` : ""}`}
              className={`flex h-10 w-10 items-center justify-center rounded-xl ring-1 backdrop-blur transition ${
                isDark
                  ? "bg-white/10 text-white ring-white/10 hover:bg-white/20"
                  : "bg-white/70 text-slate-700 ring-slate-200 hover:bg-white"
              }`}
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </header>

        {/* Board tabs */}
        <div className="mb-6 flex flex-wrap gap-2">
          {BOARDS.map((b) => {
            const active = b.id === activeBoardId;
            return (
              <button
                key={b.id}
                onClick={() => setActiveBoardId(b.id)}
                className={`rounded-full px-4 py-2 text-sm font-medium transition ${
                  active
                    ? "bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-lg shadow-fuchsia-500/30"
                    : isDark
                      ? "bg-white/10 text-indigo-100 ring-1 ring-white/10 backdrop-blur hover:bg-white/20"
                      : "bg-white/70 text-slate-700 ring-1 ring-slate-200 backdrop-blur hover:bg-white"
                }`}
              >
                {b.title}
              </button>
            );
          })}
        </div>

        <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className={`text-xl font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
              {activeBoard.title}
            </h2>
            <p className={`text-sm ${isDark ? "text-indigo-200/70" : "text-slate-600"}`}>
              {activeBoard.subtitle}
            </p>
          </div>
          {activeBoard.id !== "dashboard" && (
            <Button
              onClick={() => openNew(activeBoard.id, activeBoard.columns[0].id)}
              className="bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white shadow-md shadow-fuchsia-500/30 hover:from-indigo-600 hover:to-fuchsia-600"
            >
              <Plus className="mr-1.5 h-4 w-4" /> Add to {activeBoard.title}
            </Button>
          )}
        </div>

        {activeBoard.id === "dashboard" ? (
          <DashboardView rows={rows} isDark={isDark} onJump={setActiveBoardId} />
        ) : activeBoard.id === "opportunities" ? (
          <OpportunitiesTable
            rows={rowsByColumn["pipeline"]}
            isDark={isDark}
            onEdit={openEdit}
            onDelete={remove}
            onToggle={toggleDone}
            onAdd={() => openNew("opportunities", "pipeline")}
          />
        ) : (
          <div
            className={`grid gap-4 ${
              activeBoard.columns.length === 1
                ? "grid-cols-1"
                : activeBoard.columns.length === 2
                  ? "grid-cols-1 md:grid-cols-2"
                  : activeBoard.columns.length === 3
                    ? "grid-cols-1 md:grid-cols-3"
                    : "grid-cols-1 sm:grid-cols-2 xl:grid-cols-4"
            }`}
          >
            {activeBoard.columns.map((col) => {
              const isScoreboard = activeBoard.id === "weekly" && col.id === "scoreboard";
              return (
                <div
                  key={col.id}
                  className={`flex flex-col rounded-2xl p-4 shadow-sm backdrop-blur ${
                    isDark
                      ? "border border-white/10 bg-white/5"
                      : "border border-white/70 bg-white/70"
                  }`}
                >
                  <div className="mb-3 flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <span
                        className={`inline-block h-2.5 w-2.5 rounded-full bg-gradient-to-br ${col.accent}`}
                      />
                      <h3 className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
                        {col.label}
                      </h3>
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          isDark ? "bg-white/10 text-indigo-100" : "bg-slate-100 text-slate-600"
                        }`}
                      >
                        {isScoreboard
                          ? rows.filter(
                              (x) =>
                                x.boardId === "weekly" &&
                                (x.columnId === "priorities" || x.columnId === "execution"),
                            ).length
                          : rowsByColumn[col.id].length}
                      </span>
                    </div>
                    {!isScoreboard && (
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => openNew(activeBoard.id, col.id)}
                        className={isDark ? "text-fuchsia-200 hover:text-white" : "text-indigo-600 hover:text-indigo-700"}
                      >
                        <Plus className="h-4 w-4" />
                      </Button>
                    )}
                  </div>

                  {isScoreboard ? (
                    <ScoreboardView rows={rows} isDark={isDark} />
                  ) : (
                    <div className="space-y-2">
                      {rowsByColumn[col.id].length === 0 && (
                        <button
                          onClick={() => openNew(activeBoard.id, col.id)}
                          className={`w-full rounded-xl border border-dashed px-3 py-6 text-sm transition ${
                            isDark
                              ? "border-white/15 bg-white/5 text-indigo-200/70 hover:border-fuchsia-400/50 hover:bg-white/10"
                              : "border-slate-300 bg-white/40 text-slate-500 hover:border-indigo-300 hover:bg-white/80"
                          }`}
                        >
                          + Add item
                        </button>
                      )}

                      {rowsByColumn[col.id].map((r) => {
                        const overdue =
                          !r.done && r.remindAtMs !== null && r.remindAtMs < Date.now();
                        const board = BOARDS.find((b) => b.id === r.boardId)!;
                        const fields = fieldsFor(board, r.columnId);
                        return (
                          <div
                            key={r.id}
                            className={`group rounded-xl p-3 shadow-sm transition hover:shadow-md ${
                              isDark
                                ? "border border-white/10 bg-white/10 backdrop-blur"
                                : "border border-white/80 bg-white"
                            }`}
                          >
                            <div className="flex items-start gap-2">
                              <button
                                onClick={() => toggleDone(r.id)}
                                aria-label="toggle"
                                className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border transition ${
                                  r.done
                                    ? "border-emerald-500 bg-emerald-500 text-white"
                                    : isDark
                                      ? "border-white/30 hover:border-fuchsia-400"
                                      : "border-slate-300 hover:border-indigo-400"
                                }`}
                              >
                                {r.done && <CheckCircle2 className="h-4 w-4" />}
                              </button>
                              <div className="min-w-0 flex-1">
                                <div
                                  className={`font-medium ${
                                    r.done
                                      ? isDark
                                        ? "text-indigo-200/50 line-through"
                                        : "text-slate-400 line-through"
                                      : isDark
                                        ? "text-white"
                                        : "text-slate-900"
                                  }`}
                                >
                                  {r.values.title || "(untitled)"}
                                </div>
                                {fields
                                  .filter((f) => f.key !== "title")
                                  .map((f) =>
                                    r.values[f.key] ? (
                                      <div
                                        key={f.key}
                                        className={`mt-0.5 text-xs ${isDark ? "text-indigo-200/80" : "text-slate-600"}`}
                                      >
                                        <span className={`font-medium ${isDark ? "text-indigo-200/60" : "text-slate-500"}`}>
                                          {f.label}:{" "}
                                        </span>
                                        {r.values[f.key]}
                                      </div>
                                    ) : null,
                                  )}
                                <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                                  {r.remindAtMs !== null && (
                                    <div
                                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                                        overdue
                                          ? "bg-rose-500/20 text-rose-300 ring-1 ring-rose-400/30"
                                          : isDark
                                            ? "bg-indigo-500/20 text-indigo-200 ring-1 ring-indigo-400/30"
                                            : "bg-indigo-100 text-indigo-700"
                                      }`}
                                    >
                                      <Clock className="h-3 w-3" />
                                      {formatIST(r.remindAtMs)}
                                    </div>
                                  )}
                                  {r.remindAtMs !== null && (
                                    <span
                                      className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] ${
                                        isDark ? "bg-white/10 text-indigo-100" : "bg-slate-100 text-slate-600"
                                      }`}
                                      title={r.sound === false ? "Silent reminder" : "Sound on"}
                                    >
                                      {r.sound === false ? (
                                        <BellOff className="h-3 w-3" />
                                      ) : (
                                        <Bell className="h-3 w-3" />
                                      )}
                                      {r.sound === false ? "Silent" : "Sound"}
                                    </span>
                                  )}
                                </div>
                              </div>
                              <div className="flex opacity-0 transition group-hover:opacity-100">
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7"
                                  onClick={() => openEdit(r)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  size="icon"
                                  variant="ghost"
                                  className="h-7 w-7 text-rose-500 hover:text-rose-600"
                                  onClick={() => remove(r.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}



        <p className={`mt-8 text-center text-xs ${isDark ? "text-indigo-200/60" : "text-slate-500"}`}>
          Reminders fire at exact IST times (Asia/Kolkata). Allow browser notifications for pop-ups when this tab is in the background.
        </p>
      </div>

      {/* Add / edit dialog */}
      <Dialog open={dialogOpen} onOpenChange={setDialogOpen}>
        <DialogContent className="sm:max-w-lg">
          <DialogHeader>
            <DialogTitle>{editing ? "Edit item" : "New item"}</DialogTitle>
            <DialogDescription>
              Fill fields and set a reminder time in IST.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Board</Label>
                <Select
                  value={draftBoardId}
                  onValueChange={(v) => {
                    setDraftBoardId(v);
                    const b = BOARDS.find((x) => x.id === v)!;
                    setDraftColumnId(b.columns[0].id);
                  }}
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {BOARDS.filter((b) => b.id !== "dashboard").map((b) => (
                      <SelectItem key={b.id} value={b.id}>
                        {b.title}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Column</Label>
                <Select value={draftColumnId} onValueChange={setDraftColumnId}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {draftBoard.columns
                      .filter((c) => !(draftBoard.id === "weekly" && c.id === "scoreboard"))
                      .map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.label}
                        </SelectItem>
                      ))}
                  </SelectContent>
                </Select>
              </div>
            </div>

            {fieldsFor(draftBoard, draftColumnId).map((f) => (
              <div key={f.key} className="space-y-1.5">
                <Label htmlFor={f.key}>{f.label}</Label>
                {f.type === "textarea" ? (
                  <Textarea
                    id={f.key}
                    rows={3}
                    value={draftValues[f.key] ?? ""}
                    onChange={(e) =>
                      setDraftValues((p) => ({ ...p, [f.key]: e.target.value }))
                    }
                  />
                ) : f.type === "select" ? (
                  <Select
                    value={draftValues[f.key] ?? ""}
                    onValueChange={(v) =>
                      setDraftValues((p) => ({ ...p, [f.key]: v }))
                    }
                  >
                    <SelectTrigger id={f.key}>
                      <SelectValue placeholder={`Select ${f.label}`} />
                    </SelectTrigger>
                    <SelectContent>
                      {(f.options ?? []).map((opt) => (
                        <SelectItem key={opt} value={opt}>
                          {opt}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                ) : (
                  <Input
                    id={f.key}
                    value={draftValues[f.key] ?? ""}
                    onChange={(e) =>
                      setDraftValues((p) => ({ ...p, [f.key]: e.target.value }))
                    }
                  />
                )}

              </div>
            ))}

            <div className="space-y-1.5">
              <Label htmlFor="remind">Remind me at (IST)</Label>
              <Input
                id="remind"
                type="datetime-local"
                value={draftRemindIST}
                onChange={(e) => setDraftRemindIST(e.target.value)}
              />
              {draftRemindIST && istInputToEpochMs(draftRemindIST) !== null && (
                <p className="text-xs text-muted-foreground">
                  Will fire at {formatIST(istInputToEpochMs(draftRemindIST)!)}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between rounded-xl border p-3">
              <div className="flex items-center gap-2">
                {draftSound ? (
                  <Volume2 className="h-4 w-4 text-indigo-500" />
                ) : (
                  <VolumeX className="h-4 w-4 text-slate-500" />
                )}
                <div>
                  <Label className="text-sm">Play sound at reminder</Label>
                  <p className="text-xs text-muted-foreground">
                    Off = silent pop-up & notification only.
                  </p>
                </div>
              </div>
              <Switch checked={draftSound} onCheckedChange={setDraftSound} />
            </div>
          </div>

          <DialogFooter>
            <Button variant="ghost" onClick={() => setDialogOpen(false)}>
              Cancel
            </Button>
            <Button
              onClick={submit}
              className="bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white hover:from-indigo-600 hover:to-fuchsia-600"
            >
              {editing ? "Save changes" : "Add item"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Reminder popup */}
      <Dialog
        open={!!alarm}
        onOpenChange={(v) => {
          if (!v) setAlarm(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-indigo-500 via-fuchsia-500 to-rose-500 text-white shadow-lg shadow-fuchsia-500/40 animate-pulse">
              <Bell className="h-8 w-8" />
            </div>
            <DialogTitle className="text-center text-xl">⏰ Reminder</DialogTitle>
            <DialogDescription className="text-center">
              {alarm?.remindAtMs ? formatIST(alarm.remindAtMs) : ""}
            </DialogDescription>
          </DialogHeader>
          {alarm && (
            <div className="rounded-xl bg-muted p-4">
              <h3 className="font-semibold">{alarm.values.title}</h3>
              {BOARDS.find((b) => b.id === alarm.boardId)
                ?.fields.filter((f) => f.key !== "title")
                .map((f) =>
                  alarm.values[f.key] ? (
                    <p key={f.key} className="mt-1 text-sm text-muted-foreground">
                      <span className="font-medium">{f.label}:</span>{" "}
                      {alarm.values[f.key]}
                    </p>
                  ) : null,
                )}
            </div>
          )}

          <div className="flex items-center justify-between rounded-xl border p-3">
            <div className="flex items-center gap-2">
              {alarmSoundOn ? (
                <Volume2 className="h-4 w-4 text-indigo-500" />
              ) : (
                <VolumeX className="h-4 w-4 text-slate-500" />
              )}
              <div>
                <Label className="text-sm">Notification sound</Label>
                <p className="text-xs text-muted-foreground">
                  Toggle sound for this alert.
                </p>
              </div>
            </div>
            <Switch checked={alarmSoundOn} onCheckedChange={setAlarmSoundOn} />
          </div>

          <DialogFooter className="sm:justify-center">
            <Button
              variant="outline"
              onClick={() => {
                if (alarm) {
                  const newMs = Date.now() + 5 * 60_000;
                  const ist = new Date(newMs + IST_OFFSET_MIN * 60_000);
                  const pad = (n: number) => String(n).padStart(2, "0");
                  const local = `${ist.getUTCFullYear()}-${pad(ist.getUTCMonth() + 1)}-${pad(ist.getUTCDate())}T${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}`;
                  const target = rows.find((r) => r.id === alarm.id);
                  setRows((p) =>
                    p.map((r) =>
                      r.id === alarm.id
                        ? {
                            ...r,
                            remindAtMs: newMs,
                            remindAtIST: local,
                            notified: false,
                          }
                        : r,
                    ),
                  );
                  if (target) {
                    persistUpsert([
                      { ...target, remindAtMs: newMs, remindAtIST: local, notified: false },
                    ]);
                  }
                  toast("Snoozed 5 minutes");
                }
                setAlarm(null);
              }}
            >
              Snooze 5 min
            </Button>
            <Button
              onClick={() => {
                if (alarm) {
                  const target = rows.find((r) => r.id === alarm.id);
                  setRows((p) =>
                    p.map((r) => (r.id === alarm.id ? { ...r, done: true } : r)),
                  );
                  if (target) persistUpsert([{ ...target, done: true }]);
                }
                setAlarm(null);
              }}
              className="bg-gradient-to-r from-indigo-500 to-fuchsia-500 text-white hover:from-indigo-600 hover:to-fuchsia-600"
            >
              Mark done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
        </>
      )}
    </div>
  );
}

function StatPill({ label, value, dark }: { label: string; value: number; dark: boolean }) {
  return (
    <div
      className={`rounded-xl px-3 py-2 shadow-sm ring-1 backdrop-blur ${
        dark ? "bg-white/10 ring-white/10" : "bg-white/70 ring-slate-200"
      }`}
    >
      <div
        className={`text-[10px] font-medium uppercase tracking-wide ${
          dark ? "text-indigo-200/70" : "text-slate-500"
        }`}
      >
        {label}
      </div>
      <div className={`text-lg font-bold ${dark ? "text-white" : "text-slate-900"}`}>
        {value}
      </div>
    </div>
  );
}

function LiveClock() {
  const [now, setNow] = useState<string>("");
  useEffect(() => {
    const upd = () => {
      setNow(
        new Date().toLocaleTimeString("en-IN", {
          timeZone: "Asia/Kolkata",
          hour: "2-digit",
          minute: "2-digit",
          second: "2-digit",
          hour12: true,
        }),
      );
    };
    upd();
    const id = setInterval(upd, 1000);
    return () => clearInterval(id);
  }, []);
  return (
    <div className="rounded-xl bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-rose-500 px-3 py-2 text-white shadow-md shadow-fuchsia-500/30">
      <div className="text-[10px] font-medium uppercase tracking-wide opacity-90">
        IST Now
      </div>
      <div className="font-mono text-sm font-semibold">{now}</div>
    </div>
  );
}

/* ---------------- Dashboard ---------------- */

function DashboardView({
  rows,
  isDark,
  onJump,
}: {
  rows: Row[];
  isDark: boolean;
  onJump: (id: string) => void;
}) {
  const now = Date.now();
  const byBoard = (id: string) => rows.filter((r) => r.boardId === id);
  const cards = BOARDS.filter((b) => b.id !== "dashboard").map((b) => {
    const list = byBoard(b.id);
    return {
      board: b,
      total: list.length,
      done: list.filter((r) => r.done).length,
      pending: list.filter((r) => !r.done).length,
      overdue: list.filter((r) => !r.done && r.remindAtMs !== null && r.remindAtMs < now).length,
    };
  });
  const upcoming = rows
    .filter((r) => !r.done && r.remindAtMs !== null && r.remindAtMs > now)
    .sort((a, b) => (a.remindAtMs ?? 0) - (b.remindAtMs ?? 0))
    .slice(0, 6);

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {cards.map((c) => (
          <button
            key={c.board.id}
            onClick={() => onJump(c.board.id)}
            className={`text-left rounded-2xl p-4 shadow-sm ring-1 backdrop-blur transition hover:shadow-md ${
              isDark
                ? "bg-white/5 ring-white/10 hover:bg-white/10"
                : "bg-white/80 ring-white hover:bg-white"
            }`}
          >
            <div className={`text-xs font-medium uppercase tracking-wide ${isDark ? "text-indigo-200/70" : "text-slate-500"}`}>
              {c.board.title}
            </div>
            <div className={`mt-1 text-3xl font-bold ${isDark ? "text-white" : "text-slate-900"}`}>
              {c.total}
            </div>
            <div className="mt-2 flex flex-wrap gap-1.5 text-[11px]">
              <span className={`rounded-full px-2 py-0.5 ${isDark ? "bg-indigo-500/20 text-indigo-200" : "bg-indigo-100 text-indigo-700"}`}>
                Pending {c.pending}
              </span>
              <span className={`rounded-full px-2 py-0.5 ${isDark ? "bg-emerald-500/20 text-emerald-200" : "bg-emerald-100 text-emerald-700"}`}>
                Done {c.done}
              </span>
              {c.overdue > 0 && (
                <span className="rounded-full bg-rose-500/20 px-2 py-0.5 text-rose-500 ring-1 ring-rose-400/30">
                  Overdue {c.overdue}
                </span>
              )}
            </div>
          </button>
        ))}
      </div>

      <div className={`rounded-2xl p-4 shadow-sm backdrop-blur ${isDark ? "border border-white/10 bg-white/5" : "border border-white/70 bg-white/70"}`}>
        <h3 className={`mb-3 font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
          Upcoming reminders
        </h3>
        {upcoming.length === 0 ? (
          <p className={`text-sm ${isDark ? "text-indigo-200/70" : "text-slate-500"}`}>
            No upcoming reminders.
          </p>
        ) : (
          <ul className="space-y-2">
            {upcoming.map((r) => {
              const b = BOARDS.find((x) => x.id === r.boardId);
              return (
                <li
                  key={r.id}
                  className={`flex items-center justify-between rounded-xl px-3 py-2 ${isDark ? "bg-white/5" : "bg-white"}`}
                >
                  <div className="min-w-0">
                    <div className={`truncate font-medium ${isDark ? "text-white" : "text-slate-900"}`}>
                      {r.values.title || "(untitled)"}
                    </div>
                    <div className={`text-xs ${isDark ? "text-indigo-200/70" : "text-slate-500"}`}>
                      {b?.title}
                    </div>
                  </div>
                  <div className={`ml-3 shrink-0 text-xs ${isDark ? "text-indigo-200" : "text-indigo-700"}`}>
                    <Clock className="mr-1 inline h-3 w-3" />
                    {formatIST(r.remindAtMs!)}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      {/* All items grouped by board */}
      <div className="grid gap-4 lg:grid-cols-2">
        {BOARDS.filter((b) => b.id !== "dashboard").map((b) => {
          const items = rows.filter((r) => r.boardId === b.id);
          return (
            <div
              key={b.id}
              className={`rounded-2xl p-4 shadow-sm backdrop-blur ${
                isDark ? "border border-white/10 bg-white/5" : "border border-white/70 bg-white/70"
              }`}
            >
              <div className="mb-2 flex items-center justify-between">
                <h3 className={`font-semibold ${isDark ? "text-white" : "text-slate-900"}`}>
                  {b.title}
                </h3>
                <button
                  onClick={() => onJump(b.id)}
                  className={`text-xs font-medium ${isDark ? "text-fuchsia-200 hover:text-white" : "text-indigo-600 hover:text-indigo-800"}`}
                >
                  Open →
                </button>
              </div>
              {items.length === 0 ? (
                <p className={`text-sm ${isDark ? "text-indigo-200/70" : "text-slate-500"}`}>
                  Nothing here yet.
                </p>
              ) : (
                <ul className="space-y-1.5">
                  {items.map((r) => {
                    const col = b.columns.find((c) => c.id === r.columnId);
                    const overdue = !r.done && r.remindAtMs !== null && r.remindAtMs < now;
                    const fields = fieldsFor(b, r.columnId);
                    return (
                      <li
                        key={r.id}
                        className={`rounded-xl px-3 py-2 text-sm ${isDark ? "bg-white/5" : "bg-white"} ${r.done ? "opacity-60" : ""}`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className={`font-medium ${r.done ? "line-through" : ""} ${isDark ? "text-white" : "text-slate-900"}`}>
                              {r.values.title || "(untitled)"}
                            </div>
                            {fields
                              .filter((f) => f.key !== "title" && r.values[f.key])
                              .map((f) => (
                                <div
                                  key={f.key}
                                  className={`text-xs ${isDark ? "text-indigo-200/70" : "text-slate-600"}`}
                                >
                                  <span className="font-medium opacity-70">{f.label}:</span>{" "}
                                  {r.values[f.key]}
                                </div>
                              ))}
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px]">
                              {col && (
                                <span className={`rounded-full px-2 py-0.5 ${isDark ? "bg-white/10 text-indigo-100" : "bg-slate-100 text-slate-600"}`}>
                                  {col.label}
                                </span>
                              )}
                              {r.remindAtMs !== null && (
                                <span
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 ${
                                    overdue
                                      ? "bg-rose-500/20 text-rose-500 ring-1 ring-rose-400/30"
                                      : isDark
                                        ? "bg-indigo-500/20 text-indigo-200"
                                        : "bg-indigo-100 text-indigo-700"
                                  }`}
                                >
                                  <Clock className="h-3 w-3" />
                                  {formatIST(r.remindAtMs)}
                                </span>
                              )}
                              <span className={`rounded-full px-2 py-0.5 ${r.done ? (isDark ? "bg-emerald-500/20 text-emerald-200" : "bg-emerald-100 text-emerald-700") : (isDark ? "bg-white/10 text-indigo-100" : "bg-slate-100 text-slate-600")}`}>
                                {r.done ? "Done" : "Pending"}
                              </span>
                            </div>
                          </div>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------------- Opportunities Table ---------------- */

function OpportunitiesTable({
  rows,
  isDark,
  onEdit,
  onDelete,
  onToggle,
  onAdd,
}: {
  rows: Row[];
  isDark: boolean;
  onEdit: (r: Row) => void;
  onDelete: (id: string) => void;
  onToggle: (id: string) => void;
  onAdd: () => void;
}) {
  return (
    <div
      className={`overflow-hidden rounded-2xl shadow-sm backdrop-blur ${
        isDark ? "border border-white/10 bg-white/5" : "border border-white/70 bg-white/70"
      }`}
    >
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className={isDark ? "bg-white/10 text-indigo-100" : "bg-slate-100 text-slate-700"}>
              <th className="px-3 py-2 text-left font-semibold">Opportunity</th>
              <th className="px-3 py-2 text-left font-semibold">Value</th>
              <th className="px-3 py-2 text-left font-semibold">Stage</th>
              <th className="px-3 py-2 text-left font-semibold">Owner</th>
              <th className="px-3 py-2 text-left font-semibold">Reminder</th>
              <th className="px-3 py-2 text-right font-semibold">Actions</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && (
              <tr>
                <td colSpan={6} className={`px-3 py-6 text-center ${isDark ? "text-indigo-200/70" : "text-slate-500"}`}>
                  No opportunities yet.
                </td>
              </tr>
            )}
            {rows.map((r) => {
              const overdue = !r.done && r.remindAtMs !== null && r.remindAtMs < Date.now();
              return (
                <tr
                  key={r.id}
                  className={`border-t ${isDark ? "border-white/10" : "border-slate-200"} ${r.done ? "opacity-60" : ""}`}
                >
                  <td className="px-3 py-2">
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => onToggle(r.id)}
                        className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                          r.done
                            ? "border-emerald-500 bg-emerald-500 text-white"
                            : isDark
                              ? "border-white/30"
                              : "border-slate-300"
                        }`}
                      >
                        {r.done && <CheckCircle2 className="h-3 w-3" />}
                      </button>
                      <span className={r.done ? "line-through" : ""}>
                        {r.values.title || "(untitled)"}
                      </span>
                    </div>
                  </td>
                  <td className="px-3 py-2">{r.values.value || "—"}</td>
                  <td className="px-3 py-2">
                    {r.values.stage ? (
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs ${
                          isDark ? "bg-indigo-500/20 text-indigo-200" : "bg-indigo-100 text-indigo-700"
                        }`}
                      >
                        {r.values.stage}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2">{r.values.owner || "—"}</td>
                  <td className="px-3 py-2">
                    {r.remindAtMs !== null ? (
                      <span
                        className={
                          overdue
                            ? "text-rose-500"
                            : isDark
                              ? "text-indigo-200"
                              : "text-indigo-700"
                        }
                      >
                        {formatIST(r.remindAtMs)}
                      </span>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => onEdit(r)}>
                      <Pencil className="h-3.5 w-3.5" />
                    </Button>
                    <Button
                      size="icon"
                      variant="ghost"
                      className="h-7 w-7 text-rose-500 hover:text-rose-600"
                      onClick={() => onDelete(r.id)}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </Button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <div className={`border-t px-3 py-2 ${isDark ? "border-white/10" : "border-slate-200"}`}>
        <Button
          size="sm"
          variant="ghost"
          onClick={onAdd}
          className={isDark ? "text-fuchsia-200 hover:text-white" : "text-indigo-600 hover:text-indigo-700"}
        >
          <Plus className="mr-1 h-4 w-4" /> Add opportunity
        </Button>
      </div>
    </div>
  );
}

/* ---------------- Leadership Scoreboard ---------------- */

type ScoreState = Record<string, { status: "red" | "yellow" | "green" | null; note: string }>;
const SCORE_KEY = "leadership-planner:scoreboard:v1";

function ScoreboardView({ isDark }: { rows: Row[]; isDark: boolean }) {
  const [state, setState] = useState<ScoreState>(() => {
    if (typeof window === "undefined") return {};
    try {
      const raw = window.localStorage.getItem(SCORE_KEY);
      if (raw) return JSON.parse(raw) as ScoreState;
    } catch {}
    return {};
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SCORE_KEY, JSON.stringify(state));
    } catch {}
  }, [state]);

  const getEntry = (fn: string) => state[fn] ?? { status: null, note: "" };
  const setStatus = (fn: string, status: "red" | "yellow" | "green") =>
    setState((s) => ({
      ...s,
      [fn]: { ...(s[fn] ?? { status: null, note: "" }), status: s[fn]?.status === status ? null : status },
    }));
  const setNote = (fn: string, note: string) =>
    setState((s) => ({ ...s, [fn]: { ...(s[fn] ?? { status: null, note: "" }), note } }));

  const dots: { key: "red" | "yellow" | "green"; cls: string; ring: string; label: string }[] = [
    { key: "red", cls: "bg-rose-500", ring: "ring-rose-400", label: "At risk" },
    { key: "yellow", cls: "bg-amber-400", ring: "ring-amber-300", label: "In progress" },
    { key: "green", cls: "bg-emerald-500", ring: "ring-emerald-400", label: "On track" },
  ];

  return (
    <div className="space-y-2">
      {BUSINESS_FUNCTIONS.map((fn) => {
        const entry = getEntry(fn);
        return (
          <div
            key={fn}
            className={`rounded-xl p-3 ${
              isDark ? "border border-white/10 bg-white/10" : "border border-white/80 bg-white"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <div className={`text-sm font-medium ${isDark ? "text-white" : "text-slate-900"}`}>
                {fn}
              </div>
              <div className="flex items-center gap-1.5">
                {dots.map((d) => (
                  <button
                    key={d.key}
                    type="button"
                    title={d.label}
                    aria-label={`${fn} ${d.label}`}
                    onClick={() => setStatus(fn, d.key)}
                    className={`h-5 w-5 rounded-full ${d.cls} transition ${
                      entry.status === d.key ? `ring-2 ring-offset-2 ${d.ring} ${isDark ? "ring-offset-slate-900" : "ring-offset-white"}` : "opacity-70 hover:opacity-100"
                    }`}
                  />
                ))}
              </div>
            </div>
            <input
              type="text"
              value={entry.note}
              onChange={(e) => setNote(fn, e.target.value)}
              placeholder="Add a note…"
              className={`mt-2 w-full rounded-lg px-2.5 py-1.5 text-xs outline-none transition ${
                isDark
                  ? "border border-white/10 bg-white/5 text-white placeholder:text-indigo-200/50 focus:border-white/30"
                  : "border border-slate-200 bg-white text-slate-900 placeholder:text-slate-400 focus:border-indigo-400"
              }`}
            />
          </div>
        );
      })}
    </div>
  );
}


