/** Types shared by the client and the API. Dates travel as ISO strings. */

export const CATEGORIES = ["study", "personal", "projects", "fitness", "finance", "other"] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_LABEL: Record<Category, string> = {
  study: "Estudio",
  personal: "Personal",
  projects: "Trabajo/proyectos",
  fitness: "Fitness",
  finance: "Finanzas",
  other: "Otros",
};

export const PRIORITIES = ["low", "medium", "high"] as const;
export type Priority = (typeof PRIORITIES)[number];
export const PRIORITY_LABEL: Record<Priority, string> = { low: "Baja", medium: "Media", high: "Alta" };

export type Task = {
  id: string;
  title: string;
  description: string | null;
  dueDate: string | null; // YYYY-MM-DD
  dueTime: string | null; // HH:mm
  durationMin: number | null;
  priority: Priority;
  category: Category;
  completed: boolean;
  completedAt: string | null;
  sortOrder: number;
  googleEventId: string | null;
  googleCalendarId: string | null;
  createdAt: string;
};

/** What an agenda entry is, used for labels and icons. */
export type AgendaKind = "event" | "appointment" | "reminder" | "task" | "study" | "workout";

export const KIND_LABEL: Record<AgendaKind, string> = {
  event: "Evento",
  appointment: "Cita",
  reminder: "Recordatorio",
  task: "Tarea",
  study: "Estudio",
  workout: "Entreno",
};

export type AgendaSource = "google" | "task" | "study" | "workout" | "demo";

export type AgendaItem = {
  id: string;
  source: AgendaSource;
  kind: AgendaKind;
  category: Category;
  title: string;
  start: string; // ISO instant (all-day: local midnight of the date)
  end: string | null;
  allDay: boolean;
  status: "pending" | "done" | "confirmed" | "tentative" | "planned";
  description?: string | null;
  location?: string | null;
  calendarId?: string;
  calendarName?: string;
  color?: string | null;
  htmlLink?: string | null;
  /** id of the underlying task / study session / workout / Google event */
  refId: string;
  /** Set on example data shown while Google Calendar is not connected. */
  demo?: boolean;
};

export type AgendaResponse = {
  items: AgendaItem[];
  calendar: { connected: boolean; demo: boolean; error?: string };
};

export type CalendarInfo = {
  id: string;
  summary: string;
  primary: boolean;
  color: string | null;
  accessRole: string;
  visible: boolean;
  timeZone?: string;
};

export type EventInput = {
  title: string;
  start: string; // ISO with offset, or YYYY-MM-DD for all-day
  end: string;
  allDay?: boolean;
  description?: string;
  location?: string;
  calendarId?: string;
  reminderMin?: number | null;
  category?: Category;
  timeZone?: string;
};

export type Subject = {
  id: string;
  name: string;
  color: string | null;
  goal: string | null;
  examDate: string | null;
  targetMinutes: number | null;
  archived: boolean;
  doneMinutes: number;
};

export type StudySession = {
  id: string;
  subjectId: string | null;
  startedAt: string;
  durationMin: number;
  status: "done" | "planned";
  notes: string | null;
  googleEventId: string | null;
};

export const WORKOUT_TYPES = ["football", "gym", "running", "cycling", "swimming", "walking", "other"] as const;
export type WorkoutType = (typeof WORKOUT_TYPES)[number];
export const WORKOUT_LABEL: Record<WorkoutType, string> = {
  football: "Fútbol",
  gym: "Gym",
  running: "Correr",
  cycling: "Bici",
  swimming: "Natación",
  walking: "Caminar",
  other: "Otro",
};

export type Workout = {
  id: string;
  type: WorkoutType;
  title: string | null;
  startedAt: string;
  durationMin: number;
  distanceKm: number | null;
  notes: string | null;
  status: "done" | "planned";
  googleEventId: string | null;
};

export type Position = {
  id: string;
  ticker: string;
  name: string | null;
  symbol: string;
  quantity: number;
  avgPrice: number;
  currency: string;
};

export type Quote = {
  symbol: string;
  price: number;
  previousClose: number;
  change: number;
  changePct: number;
  currency: string;
  asOf: string | null; // latest trading day reported by the provider
  fetchedAt: string;
  source: string;
  stale: boolean;
};

export type PositionView = Position & {
  quote: Quote | null;
  quoteError?: string;
  /** Values in the position currency */
  marketValue: number | null;
  costBasis: number;
  dayChange: number | null;
  totalReturn: number | null;
  totalReturnPct: number | null;
  /** Values converted to the portfolio base currency */
  marketValueBase: number | null;
  costBasisBase: number | null;
  dayChangeBase: number | null;
};

export type PortfolioResponse = {
  baseCurrency: string;
  positions: PositionView[];
  summary: {
    totalValue: number | null;
    dayChange: number | null;
    dayChangePct: number | null;
    totalCost: number | null;
    totalReturn: number | null;
    totalReturnPct: number | null;
    complete: boolean; // false when some price or FX rate is missing
  };
  provider: { name: string; configured: boolean };
  fx: Record<string, { rate: number; asOf: string | null }>;
};

export type Settings = {
  name: string;
  timezone: string;
  baseCurrency: "EUR" | "USD";
  theme: "system" | "light" | "dark";
  showDemoData: boolean;
  gmailEnabled: boolean;
  aiEnabled: boolean;
  visibleCalendars: string[] | null;
  defaultCalendarId: string | null;
  defaultReminderMin: number | null;
};

export type IntegrationsStatus = {
  auth: { password: boolean; google: boolean; open: boolean };
  google: {
    configured: boolean;
    connected: boolean;
    status: "connected" | "error" | "disconnected";
    email: string | null;
    connectedAt: string | null;
    scopes: { calendar: boolean; gmail: boolean; health: boolean };
  };
  finance: { provider: string; configured: boolean };
  ai: { configured: boolean; provider: string | null; enabled: boolean };
  database: "postgres" | "pglite";
};

export type ImportantEmail = {
  id: string;
  threadId: string;
  subject: string;
  from: string;
  date: string;
  kind: "appointment" | "booking" | "confirmation" | "event" | "invoice" | "important";
  link: string;
};

export type FitnessDay = {
  date: string; // YYYY-MM-DD
  steps: number | null;
  distanceKm: number | null;
  caloriesKcal: number | null;
  activeZoneMinutes: number | null;
};

export type FitnessSummary = {
  connected: boolean;
  status: "connected" | "not_connected" | "missing_scope" | "error";
  error?: string;
  today: FitnessDay | null;
  week: FitnessDay[];
  restingHeartRate: number | null;
  sleep: { date: string; minutesAsleep: number; start: string; end: string } | null;
  exercises: { id: string; name: string; start: string; durationMin: number; caloriesKcal: number | null; distanceKm: number | null }[];
  unavailable: string[]; // data types the account didn't grant or returned errors
  fetchedAt: string;
};

export type ParsedCommand =
  | { type: "create"; target: "event" | "task"; draft: DraftItem; confidence: number }
  | { type: "navigate"; href: string; label: string }
  | { type: "action"; action: "open-add" | "sync" | "toggle-theme"; label: string }
  | { type: "unknown" };

export type DraftItem = {
  title: string;
  date: string | null; // YYYY-MM-DD
  startTime: string | null; // HH:mm
  endTime: string | null; // HH:mm
  category: Category;
  kind: AgendaKind;
};
