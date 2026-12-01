import {
  CalendarDays,
  CircleDot,
  Hash,
  ListChecks,
  type LucideIcon,
  SquareCheck,
  Type,
} from "lucide-react";
import type { CustomFieldType } from "@/lib/custom-fields";

/** Ícone de cada tipo de campo (D26), sempre ao lado do nome do campo ou do tipo. */
export const FIELD_TYPE_ICONS: Record<CustomFieldType, LucideIcon> = {
  TEXT: Type,
  NUMBER: Hash,
  DATE: CalendarDays,
  SINGLE_SELECT: CircleDot,
  MULTI_SELECT: ListChecks,
  CHECKBOX: SquareCheck,
};
