import { describe, expect, it } from "vitest";
import { parseCommand, parseDraft } from "../nlp";

// Thursday 24 Sept 2026, 10:00 local
const NOW = new Date(2026, 8, 24, 10, 0);

describe("parseDraft", () => {
  it("parses the canonical example", () => {
    const r = parseDraft("Estudiar matemáticas mañana de 17:00 a 18:30", NOW);
    expect(r.draft).toMatchObject({ title: "Estudiar matemáticas", date: "2026-09-25", startTime: "17:00", endTime: "18:30", category: "study" });
    expect(r.target).toBe("event");
  });

  it("understands 'a las 17' and defaults to one hour", () => {
    const r = parseDraft("Estudiar mañana a las 17", NOW);
    expect(r.draft).toMatchObject({ title: "Estudiar", date: "2026-09-25", startTime: "17:00", endTime: "18:00" });
  });

  it("handles weekdays and command verbs", () => {
    const r = parseDraft("Crear entrenamiento el viernes a las 18", NOW);
    expect(r.draft).toMatchObject({ title: "Entrenamiento", date: "2026-09-25", startTime: "18:00", category: "fitness", kind: "workout" });
  });

  it("same weekday means next week", () => {
    expect(parseDraft("Gym el jueves a las 19", NOW).draft.date).toBe("2026-10-01");
    expect(parseDraft("Gym este jueves a las 19", NOW).draft.date).toBe("2026-09-24");
  });

  it("distinguishes 'mañana' (tomorrow) from 'por la mañana'", () => {
    const r = parseDraft("Dentista mañana por la mañana", NOW);
    expect(r.draft).toMatchObject({ title: "Dentista", date: "2026-09-25", startTime: "10:00", kind: "appointment" });
  });

  it("afternoon hints and half hours", () => {
    expect(parseDraft("Inglés a las 5 y media de la tarde", NOW).draft.startTime).toBe("17:30");
    expect(parseDraft("Clase a las 9", NOW).draft.startTime).toBe("09:00");
    expect(parseDraft("Fútbol a las 6", NOW).draft.startTime).toBe("18:00");
  });

  it("durations", () => {
    expect(parseDraft("Correr hoy a las 19 durante 45 min", NOW).draft.endTime).toBe("19:45");
    expect(parseDraft("Estudiar física el lunes a las 16 durante 2 horas", NOW).draft).toMatchObject({ date: "2026-09-28", endTime: "18:00" });
    expect(parseDraft("Proyecto hoy a las 16 hora y media", NOW).draft.endTime).toBe("17:30");
  });

  it("explicit dates", () => {
    expect(parseDraft("Examen de matemáticas el 4 de octubre", NOW).draft).toMatchObject({ title: "Examen de matemáticas", date: "2026-10-04" });
    expect(parseDraft("Entregar trabajo 2/10", NOW).draft.date).toBe("2026-10-02");
    expect(parseDraft("Cumple de Lucas el 20 de enero", NOW).draft.date).toBe("2027-01-20");
  });

  it("time ranges with dash", () => {
    expect(parseDraft("Fútbol 18-20 el sábado", NOW).draft).toMatchObject({ title: "Fútbol", date: "2026-09-26", startTime: "18:00", endTime: "20:00" });
  });

  it("tasks without time", () => {
    const r = parseDraft("Tarea: terminar vídeo mañana", NOW);
    expect(r.target).toBe("task");
    expect(r.draft).toMatchObject({ title: "Terminar vídeo", date: "2026-09-25", startTime: null, category: "projects" });
  });

  it("relative days", () => {
    expect(parseDraft("Revisar proyecto dentro de 3 días", NOW).draft.date).toBe("2026-09-27");
    expect(parseDraft("Llamar al banco pasado mañana", NOW).draft.date).toBe("2026-09-26");
  });
});

describe("parseCommand", () => {
  it("navigation", () => {
    expect(parseCommand("Mostrar mis tareas", NOW)).toMatchObject({ type: "navigate", href: "/tareas" });
    expect(parseCommand("Ver inversiones", NOW)).toMatchObject({ type: "navigate", href: "/finanzas" });
    expect(parseCommand("Qué tengo mañana", NOW)).toMatchObject({ type: "navigate", href: "/timeline?date=2026-09-25" });
  });

  it("actions", () => {
    expect(parseCommand("Agregar evento", NOW)).toMatchObject({ type: "action", action: "open-add" });
  });

  it("creation", () => {
    const r = parseCommand("Estudiar mañana a las 17", NOW);
    expect(r).toMatchObject({ type: "create", target: "event", draft: { title: "Estudiar", startTime: "17:00" } });
  });
});
