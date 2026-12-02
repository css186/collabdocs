import type { Database } from "./index.js";
import { users } from "./schema.js";

export interface DemoUserSeed {
  id: string;
  name: string;
  email: string;
  color: string;
}

export const DEFAULT_DEMO_USER_ID = "00000000-0000-4000-8000-000000000001";

export const DEMO_USERS: readonly DemoUserSeed[] = [
  {
    id: "00000000-0000-4000-8000-000000000001",
    name: "Alice Chen",
    email: "alice@collabdocs.demo",
    color: "#2563eb",
  },
  {
    id: "00000000-0000-4000-8000-000000000002",
    name: "Bob Lin",
    email: "bob@collabdocs.demo",
    color: "#059669",
  },
  {
    id: "00000000-0000-4000-8000-000000000003",
    name: "Carol Wang",
    email: "carol@collabdocs.demo",
    color: "#d97706",
  },
];

export async function seedDemoUsers(db: Database): Promise<void> {
  await db
    .insert(users)
    .values(
      DEMO_USERS.map((user) => ({
        id: user.id,
        name: user.name,
        email: user.email,
        color: user.color,
      }))
    )
    .onConflictDoNothing();
}
