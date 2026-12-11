import { useState } from "react";
import { Outlet, useLocation } from "react-router-dom";
import { SidebarInset, SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { Separator } from "@/components/ui/separator";
import { AppSidebar } from "./AppSidebar";
import { BusinessSwitcher } from "./BusinessSwitcher";
import { ALL_NAV_ITEMS } from "@/lib/nav";
import { useWorkspace } from "@/lib/workspace";
import { useTeamSync } from "@/hooks/useTeamSync";
import { FloatingNotes, NotesHeaderButton } from "@/components/layout/FloatingNotes";
import { PendingSignupsBanner } from "@/components/team/SignupsCard";
import { cn } from "@/lib/utils";
import { WidthToggle } from "./WidthToggle";

const WIDE_KEY = "superflow:wide";
const readWide = () => { try { return localStorage.getItem(WIDE_KEY) === "1"; } catch { return false; } };

export function AppLayout() {
  const { pathname } = useLocation();
  const current = ALL_NAV_ITEMS.find((i) => i.path === pathname);
  const { workspace, isTeam } = useWorkspace();
  useTeamSync(workspace?.id, isTeam);
  const [wide, setWide] = useState(readWide);
  const toggleWide = () => setWide((w) => { try { localStorage.setItem(WIDE_KEY, w ? "0" : "1"); } catch { /* sem storage */ } return !w; });

  return (
    <SidebarProvider>
      <AppSidebar />
      <SidebarInset>
        <header className="sticky top-0 z-20 flex h-[calc(3.5rem+env(safe-area-inset-top))] items-center gap-2 border-b bg-card/85 px-3 pt-[env(safe-area-inset-top)] backdrop-blur sm:gap-3 sm:px-4">
          <SidebarTrigger className="-ml-1 size-10 md:size-7" />
          <Separator orientation="vertical" className="h-5" />
          {/* Celular: o nome da tela aparece e ocupa o espaço que sobra; o seletor de negócio fica compacto. */}
          <p className="min-w-0 flex-1 truncate font-heading text-sm font-medium sm:flex-none">{current?.label ?? "Superflow"}</p>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <NotesHeaderButton />
            <WidthToggle wide={wide} onToggle={toggleWide} />
            <BusinessSwitcher />
          </div>
        </header>
        <PendingSignupsBanner />
        <main className={cn("mx-auto w-full flex-1 p-4 pb-[calc(2rem+env(safe-area-inset-bottom))] md:p-6 md:pb-20", wide ? "max-w-none" : "max-w-7xl")}>
          <Outlet />
        </main>
      </SidebarInset>
      <FloatingNotes />
    </SidebarProvider>
  );
}
