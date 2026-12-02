import { ChevronDown } from "lucide-react";
import type { UserProfile } from "../api/documents.ts";

interface UserSwitcherProps {
  users: UserProfile[];
  currentUser: UserProfile;
  onChangeUser: (user: UserProfile) => void;
}

export function UserSwitcher({ users, currentUser, onChangeUser }: UserSwitcherProps) {
  return (
    <div className="relative inline-flex items-center">
      <span
        className="pointer-events-none absolute left-2.5 h-2.5 w-2.5 rounded-full"
        style={{ backgroundColor: currentUser.color }}
        aria-hidden="true"
      />
      <select
        aria-label="Active user"
        value={currentUser.id}
        onChange={(event) => {
          const next = users.find((user) => user.id === event.target.value);
          if (next) onChangeUser(next);
        }}
        className="appearance-none rounded-lg border border-slate-200 bg-slate-50 py-1.5 pr-7 pl-7 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 focus:border-blue-500 focus:bg-white focus:outline-none sm:text-sm"
      >
        {users.map((user) => (
          <option key={user.id} value={user.id}>
            {user.name}
          </option>
        ))}
      </select>
      <ChevronDown
        className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-slate-400"
        aria-hidden="true"
      />
    </div>
  );
}
