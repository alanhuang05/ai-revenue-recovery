import { notFound } from "next/navigation";
import { NotFoundError } from "@/server/errors";

/** Turns a missing record into a 404 page. */
export function orNotFound<T>(load: () => T): T {
  try {
    return load();
  } catch (error) {
    if (error instanceof NotFoundError) notFound();
    throw error;
  }
}
