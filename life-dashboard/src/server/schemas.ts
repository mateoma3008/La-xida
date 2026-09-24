import "server-only";
import { z } from "zod";
import { CATEGORIES } from "@/types";
import { zIso } from "./http";

export const eventInputSchema = z
  .object({
    title: z.string().trim().min(1, "El título es obligatorio").max(300),
    start: zIso,
    end: zIso,
    allDay: z.boolean().optional(),
    description: z.string().max(8000).optional(),
    location: z.string().max(500).optional(),
    calendarId: z.string().max(300).optional(),
    reminderMin: z.number().int().min(0).max(40320).nullable().optional(),
    category: z.enum(CATEGORIES).optional(),
    timeZone: z.string().max(64).optional(),
  })
  .refine((e) => new Date(e.end) >= new Date(e.start), { message: "La hora de fin debe ser posterior al inicio" });
