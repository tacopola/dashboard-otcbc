"use client";

import Image from "next/image";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Briefcase, HardHat, Building2, Award, Users as UsersIcon, UserCog, LogOut } from "lucide-react";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import type { CurrentUser } from "@/lib/auth";
import { logoutAction } from "@/app/(app)/actions";

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .map((p) => p[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();
}

const roleLabels: Record<CurrentUser["role"], string> = {
  admin: "Admin",
  hr: "HR",
};

const navItems = [
  { href: "/office-staff-certificates", label: "Office staff certificates", icon: Briefcase },
  { href: "/worker-certificates", label: "Worker certificates", icon: HardHat },
  { href: "/company-certificates", label: "Company certificates", icon: Building2 },
  { href: "/certification-types", label: "Certification types", icon: Award },
  { href: "/employees", label: "Employees", icon: UsersIcon },
];

export function AppShell({
  user,
  title,
  description,
  children,
}: {
  user: CurrentUser;
  title: string;
  description?: string;
  children: React.ReactNode;
}) {
  const isAdmin = user.role === "admin";
  const pathname = usePathname();

  const navItemClass = (href: string) => {
    const isActive = pathname === href;
    return `flex items-center gap-3 rounded-sm px-3 py-2 text-sm font-semibold transition-colors ${
      isActive
        ? "bg-primary text-primary-foreground shadow-sm"
        : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-accent-foreground"
    }`;
  };

  return (
    <div className="flex min-h-screen bg-background">
      <aside className="fixed inset-y-0 left-0 flex w-64 flex-col border-r border-sidebar-border bg-sidebar">
        <div className="flex items-center px-5 py-5">
          <Image
            src="/ong-teng-logo.png"
            alt="Ong Teng Chong Building Contractor"
            width={220}
            height={38}
            className="h-9 w-auto"
            priority
          />
        </div>

        <Separator className="bg-sidebar-border" />

        <nav className="flex-1 space-y-1 px-3 py-4">
          {navItems.map(({ href, label, icon: Icon }) => (
            <Link key={href} href={href} className={navItemClass(href)}>
              <Icon className="h-4 w-4" />
              {label}
            </Link>
          ))}
          {isAdmin && (
            <Link href="/users" className={navItemClass("/users")}>
              <UserCog className="h-4 w-4" />
              User accounts
            </Link>
          )}
        </nav>

        <Separator className="bg-sidebar-border" />

        <div className="flex items-center gap-3 px-4 py-4">
          <Avatar className="h-9 w-9">
            <AvatarFallback className="bg-primary text-primary-foreground">
              {initials(user.name)}
            </AvatarFallback>
          </Avatar>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-foreground">{user.name}</p>
            <p className="truncate text-[11px] uppercase tracking-wide text-sidebar-foreground/50">
              {roleLabels[user.role]}
            </p>
          </div>
          <form action={logoutAction}>
            <Button
              type="submit"
              variant="ghost"
              size="icon"
              className="h-8 w-8 shrink-0 text-sidebar-foreground/60 hover:bg-sidebar-accent hover:text-accent-foreground"
              title="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </form>
        </div>
      </aside>

      <div className="ml-64 flex flex-1 flex-col">
        <header className="sticky top-0 z-10 border-b border-border bg-background/95 px-8 py-5 backdrop-blur">
          <h1 className="font-display text-2xl font-bold tracking-tight text-foreground">
            {title}
          </h1>
          {description && <p className="mt-0.5 text-sm text-muted-foreground">{description}</p>}
        </header>
        <main className="flex-1 px-8 py-6">{children}</main>
      </div>
    </div>
  );
}
