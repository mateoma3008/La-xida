import type { Metadata } from "next";
import { TasksView } from "@/components/views/tasks";

export const metadata: Metadata = { title: "Tareas" };

export default function Page() {
  return <TasksView />;
}
