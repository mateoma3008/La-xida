import { CalendarDays, CheckSquare, GraduationCap, HeartPulse, Home, LineChart, ListOrdered, Settings, Sun } from "lucide-react";

export const NAV_ITEMS = [
  { href: "/", label: "Inicio", icon: Home, keywords: ["dashboard", "home", "resumen"] },
  { href: "/hoy", label: "Hoy", icon: Sun, keywords: ["hoy", "día", "today"] },
  { href: "/calendario", label: "Calendario", icon: CalendarDays, keywords: ["semana", "mes", "eventos"] },
  { href: "/tareas", label: "Tareas", icon: CheckSquare, keywords: ["pendientes", "todo"] },
  { href: "/estudio", label: "Estudio", icon: GraduationCap, keywords: ["materias", "exámenes", "examen"] },
  { href: "/fitness", label: "Fitness", icon: HeartPulse, keywords: ["deporte", "entrenamientos", "fitbit", "pasos", "sueño"] },
  { href: "/finanzas", label: "Finanzas", icon: LineChart, keywords: ["inversiones", "portfolio", "apple", "vwce"] },
  { href: "/timeline", label: "Timeline", icon: ListOrdered, keywords: ["agenda", "cronología", "mi día"] },
  { href: "/ajustes", label: "Configuración", icon: Settings, keywords: ["ajustes", "integraciones", "privacidad", "google"] },
] as const;

/** Mobile bottom bar: the four most used + "Más". */
export const MOBILE_PRIMARY = ["/", "/timeline", "/calendario", "/tareas"];
