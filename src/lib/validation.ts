import { z } from "zod";
import { citySchema } from "./cities";
import { inForecastWindow, SLOT_DEFINITIONS, torontoDateTime, type SlotStart } from "./timezone";

const controlCharacter = /[\p{Cc}\p{Cf}]/u;

function plainText(label: string, maximum: number) {
  return z.string({ error: `Enter ${label}.` }).trim()
    .refine((value) => [...value].length >= 2, `Enter ${label} using at least 2 characters.`)
    .refine((value) => [...value].length <= maximum, `Use ${maximum} characters or fewer.`)
    .refine((value) => !controlCharacter.test(value), `Enter ${label} on a single line.`);
}

export const slotStartSchema = z.enum(SLOT_DEFINITIONS.map(({ start }) => start), {
  error: "Choose one of the listed showing times.",
});

export const bookingSchema = z.strictObject({
  cityId: citySchema,
  propertyAddress: plainText("a property address", 180),
  agentName: plainText("an agent name", 80),
  date: z.iso.date({ error: "Choose a valid showing date." }),
  slotStart: slotStartSchema,
  requestId: z.uuidv4({ error: "This booking request is invalid. Please try again." }),
});

export function isBookableTime(date: string, slotStart: SlotStart, now: Date): boolean {
  const start = torontoDateTime(date, slotStart);
  return !!start && start > now && inForecastWindow(date, now);
}
