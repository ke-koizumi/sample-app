import { Building2, CalendarDays, Home, Settings } from "lucide-react";
import type { ReactNode } from "react";
import { NavLink, Outlet } from "react-router";

function App() {
  return (
    <div className="min-h-screen bg-gray-100 text-gray-950">
      <header className="border-b border-gray-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-4 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-medium text-teal-700">MeetingRoom</p>
            <p className="text-xl font-semibold">会議室予約管理</p>
          </div>
          <nav className="flex flex-wrap gap-2" aria-label="メインナビゲーション">
            <NavigationLink icon={<Home size={16} />} to="/">
              ホーム
            </NavigationLink>
            <NavigationLink icon={<Building2 size={16} />} to="/rooms">
              会議室
            </NavigationLink>
            <NavigationLink icon={<CalendarDays size={16} />} to="/reservations">
              予約
            </NavigationLink>
            <NavigationLink icon={<Settings size={16} />} to="/settings">
              設定
            </NavigationLink>
          </nav>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl px-5 py-8">
        <Outlet />
      </main>
    </div>
  );
}

function NavigationLink({ children, icon, to }: { children: string; icon: ReactNode; to: string }) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        [
          "inline-flex h-9 items-center gap-2 rounded-md px-3 text-sm font-medium transition",
          isActive
            ? "bg-teal-700 text-white"
            : "text-gray-600 hover:bg-gray-100 hover:text-gray-950",
        ].join(" ")
      }
    >
      {icon}
      {children}
    </NavLink>
  );
}

export default App;
