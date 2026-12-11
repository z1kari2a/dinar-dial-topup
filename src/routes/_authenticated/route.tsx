import { createFileRoute, Link, Navigate, Outlet, redirect, useNavigate, useRouterState } from "@tanstack/react-router";
import { Activity, Blocks, Gamepad2, History, Home, Layers, LogOut, Menu, PlugZap, Receipt, ScrollText, Settings, Smartphone, Sparkles, Store, UserRound, Users } from "lucide-react";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Sheet, SheetClose, SheetContent, SheetTitle, SheetTrigger } from "@/components/ui/sheet";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Skeleton } from "@/components/ui/skeleton";
import { supabase } from "@/integrations/supabase/client";
import { errorText, useAdminData } from "@/lib/admin-client";
import { useBrand } from "@/lib/catalog-client";
import { useCustomerData } from "@/lib/customer-client";

export const Route = createFileRoute("/_authenticated")({
  ssr: false,
  beforeLoad: async () => {
    const { data } = await supabase.auth.getUser();
    if (!data.user) throw redirect({ to: "/auth" });
    return { user: data.user };
  },
  component: AdminLayout,
});

const nav = [
  { to: "/dashboard", label: "الرئيسية", icon: Home },
  { to: "/integration", label: "SofizPay Integration", icon: Blocks },
  { to: "/recharge", label: "الشحن", icon: Smartphone },
  { to: "/offers", label: "العروض", icon: Sparkles },
  { to: "/bills", label: "الفواتير", icon: Receipt },
  { to: "/customers", label: "العملاء", icon: Users },
  { to: "/categories", label: "الفئات والنسب", icon: Layers },
  { to: "/merchant", label: "إدارة التاجر", icon: Store },
  { to: "/transactions", label: "العمليات", icon: History },
  { to: "/logs", label: "سجل الاتصالات", icon: ScrollText },
  { to: "/settings", label: "إعدادات API", icon: Settings },
  { to: "/connection", label: "اختبار الاتصال", icon: PlugZap },
] as const;

const customerNav = [
  { to: "/my", label: "الشحن", icon: Smartphone },
  { to: "/my/catalog", label: "الألعاب", icon: Gamepad2 },
  { to: "/my/history", label: "سجلي", icon: History },
  { to: "/my/profile", label: "حسابي", icon: UserRound },
] as const;

/** Customer phone tab bar: recharge is the raised centre button; the account lives in the profile menu. */
const customerTabs = [
  { to: "/my/catalog", label: "الألعاب", icon: Gamepad2 },
  { to: "/my", label: "الشحن", icon: Smartphone },
  { to: "/my/history", label: "سجلي", icon: History },
] as const;

/** Phone tab bar: the home screen (with direct recharge) sits in the middle. */
const tabs = [
  { to: "/dashboard", label: "الرئيسية", icon: Home },
  { to: "/customers", label: "العملاء", icon: Users },
  { to: "/recharge", label: "الشحن", icon: Smartphone },
  { to: "/transactions", label: "العمليات", icon: History },
  { to: "/offers", label: "العروض", icon: Sparkles },
] as const;

/** Everything else lives in the profile menu so the phone header stays clean. */
const profileMenu = [
  { to: "/settings", label: "إعدادات API", icon: Settings },
  { to: "/integration", label: "SofizPay Integration", icon: Blocks },
  { to: "/bills", label: "الفواتير", icon: Receipt },
  { to: "/categories", label: "الفئات والنسب", icon: Layers },
  { to: "/merchant", label: "إدارة التاجر", icon: Store },
  { to: "/logs", label: "سجل الاتصالات", icon: ScrollText },
  { to: "/connection", label: "اختبار الاتصال", icon: PlugZap },
] as const;

function AdminLayout() {
  const { user } = Route.useRouteContext();
  const navigate = useNavigate();
  const admin = useAdminData();
  const brand = useBrand();
  const queryClient = useQueryClient();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const isAdmin = admin.data?.authorized === true;
  const customer = useCustomerData(admin.isSuccess && !isAdmin);

  async function signOut() {
    await queryClient.cancelQueries();
    queryClient.clear();
    await supabase.auth.signOut();
    void navigate({ to: "/auth", replace: true });
  }

  if (admin.isPending || (admin.isSuccess && !isAdmin && customer.isPending)) {
    return (
      <div className="mx-auto max-w-3xl space-y-4 p-6">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-32 w-full" />
      </div>
    );
  }

  if (admin.isSuccess && !isAdmin && customer.data) {
    if (pathname !== "/my" && !pathname.startsWith("/my/")) return <Navigate to="/my" replace />;
    return (
      <div className="min-h-dvh bg-background">
        <aside className="fixed inset-y-0 right-0 z-40 hidden w-64 flex-col border-s border-sidebar-border bg-sidebar text-sidebar-foreground md:flex">
          <div className="flex items-center gap-3 px-5 py-6">
            <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Activity className="size-5" /></span>
            <span className="min-w-0 truncate text-lg font-bold">{brand.name}</span>
          </div>
          <div className="mx-3 mb-4 rounded-2xl bg-primary-soft p-4">
            <p className="text-xs text-muted-foreground">رصيدك</p>
            <p className="mt-1 text-xl font-bold tabular-nums text-primary"><span dir="ltr">{customer.data.customer.balance.toFixed(2)}</span> دج</p>
          </div>
          <nav aria-label="صفحات الحساب" className="flex flex-1 flex-col gap-1 px-3">
            {customerNav.map(({ to, label, icon: Icon }) => (
              <Link key={to} to={to} activeOptions={{ exact: to === "/my" }} className="flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground" activeProps={{ className: "bg-sidebar-accent !text-sidebar-accent-foreground font-semibold" }}>
                <Icon className="size-4.5" />{label}
              </Link>
            ))}
          </nav>
          <div className="border-t border-sidebar-border p-3">
            <p dir="ltr" className="truncate px-2 text-xs text-muted-foreground">{user.email}</p>
            <button onClick={signOut} className="mt-2 flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm hover:bg-sidebar-accent"><LogOut className="size-4" />تسجيل الخروج</button>
          </div>
        </aside>
        <div className="md:pe-64">
          <header className="sticky top-0 z-30 border-b bg-card/90 backdrop-blur-md md:hidden">
            <div className="flex items-center justify-between gap-3 px-4 py-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Activity className="size-4.5" /></span>
                <span className="truncate font-bold">{brand.name}</span>
              </div>
              <DropdownMenu dir="rtl">
                <DropdownMenuTrigger aria-label="الملف الشخصي" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring">
                  <span dir="ltr">{(user.email ?? "?").slice(0, 2).toUpperCase()}</span>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-60">
                  <DropdownMenuLabel className="truncate font-normal text-muted-foreground" dir="ltr">{user.email}</DropdownMenuLabel>
                  <DropdownMenuLabel className="font-normal">رصيدك: <span dir="ltr" className="font-bold tabular-nums text-primary">{customer.data.customer.balance.toFixed(2)}</span> دج</DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem asChild><Link to="/my/profile" className="gap-2"><UserRound className="size-4" />حسابي</Link></DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onSelect={() => void signOut()} className="gap-2 text-destructive focus:text-destructive"><LogOut className="size-4" />تسجيل الخروج</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </header>
          <main className="px-4 pt-5 pb-32 md:px-8 md:py-8">
            <div className="mx-auto max-w-5xl"><Outlet /></div>
          </main>
        </div>
        <nav aria-label="حساب العميل" className="fixed inset-x-3 bottom-3 z-30 mb-[env(safe-area-inset-bottom)] rounded-3xl border bg-card/95 shadow-lg backdrop-blur-md md:hidden">
          <div className="mx-auto grid max-w-md grid-cols-3 items-end">
            {customerTabs.map(({ to, label, icon: Icon }) =>
              to === "/my" ? (
                <Link key={to} to={to} aria-label={label} activeOptions={{ exact: true }} className="flex flex-col items-center gap-1 pb-2 text-xs font-semibold text-primary">
                  <span className="-mt-6 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background"><Icon className="size-6" /></span>
                  {label}
                </Link>
              ) : (
                <Link key={to} to={to} className="flex flex-col items-center gap-1 py-2.5 text-xs text-muted-foreground" activeProps={{ className: "!text-primary font-semibold" }}><Icon className="size-5" />{label}</Link>
              ),
            )}
          </div>
        </nav>
      </div>
    );
  }

  if (isAdmin && (pathname === "/my" || pathname.startsWith("/my/"))) return <Navigate to="/dashboard" replace />;

  if (admin.isError || !admin.data.authorized) {
    return (
      <main className="flex min-h-dvh items-center justify-center bg-background px-5">
        <div className="w-full max-w-sm rounded-xl border bg-card p-7 text-center shadow-sm">
          <h1 className="text-xl font-bold">{admin.isError ? "تعذر التحقق من الصلاحية" : "حسابك بانتظار التفعيل"}</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {admin.isError ? errorText(admin.error) : "أُنشئ حسابك، ويبدأ العمل بعد أن يضيف المدير بريدك إلى قائمة العملاء. أرسل له هذا البريد:"}
          </p>
          <p dir="ltr" className="mt-3 text-sm text-muted-foreground">{user.email}</p>
          <div className="mt-5 flex justify-center gap-2">
            {admin.isError && <Button onClick={() => admin.refetch()}>أعد المحاولة</Button>}
            <Button variant="outline" onClick={signOut}>تسجيل الخروج</Button>
          </div>
        </div>
      </main>
    );
  }

  const initials = (user.email ?? "?").slice(0, 2).toUpperCase();

  return (
    <div className="min-h-dvh bg-background md:flex">
      <aside className="hidden overflow-y-auto border-e border-sidebar-border bg-sidebar text-sidebar-foreground md:sticky md:top-0 md:flex md:h-dvh md:w-64 md:shrink-0 md:flex-col">
        <div className="flex items-center gap-3 px-5 py-6">
          <span className="inline-flex size-10 items-center justify-center rounded-2xl bg-primary text-primary-foreground"><Activity className="size-5" /></span>
          <span className="min-w-0 truncate text-lg font-bold">{brand.name}</span>
        </div>
        <nav aria-label="أقسام اللوحة" className="flex flex-1 flex-col gap-1 px-3">
          {nav.map(({ to, label, icon: Icon }) => (
            <Link
              key={to}
              to={to}
              className="flex items-center gap-3 rounded-2xl px-4 py-2.5 text-sm text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
              activeProps={{ className: "bg-sidebar-accent !text-sidebar-accent-foreground font-semibold" }}
            >
              <Icon className="size-4.5" />
              {label}
            </Link>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-3">
          <p dir="ltr" className="truncate px-2 text-xs text-muted-foreground">{user.email}</p>
          <button onClick={signOut} className="mt-2 flex w-full items-center gap-3 rounded-2xl px-4 py-2.5 text-sm hover:bg-sidebar-accent">
            <LogOut className="size-4" />
            تسجيل الخروج
          </button>
        </div>
      </aside>

      <div className="min-w-0 flex-1">
        <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b bg-card/90 px-4 py-3 backdrop-blur-md md:hidden">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="inline-flex size-9 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground"><Activity className="size-4.5" /></span>
            <span className="truncate font-bold">{brand.name}</span>
          </div>
          <DropdownMenu dir="rtl">
            <DropdownMenuTrigger aria-label="الملف الشخصي" className="inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-primary-soft text-sm font-bold text-primary ring-offset-2 focus-visible:ring-2 focus-visible:ring-ring">
              <span dir="ltr">{initials}</span>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="w-60">
              <DropdownMenuLabel className="truncate font-normal text-muted-foreground" dir="ltr">{user.email}</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {profileMenu.map(({ to, label, icon: Icon }) => (
                <DropdownMenuItem key={to} asChild><Link to={to} className="gap-2"><Icon className="size-4" />{label}</Link></DropdownMenuItem>
              ))}
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => void signOut()} className="gap-2 text-destructive focus:text-destructive"><LogOut className="size-4" />تسجيل الخروج</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </header>

        <main className="px-4 pt-5 pb-32 md:px-8 md:py-8">
          <div className="mx-auto max-w-5xl">
            <Outlet />
          </div>
        </main>
      </div>

      <nav aria-label="التنقل السريع" className="fixed inset-x-3 bottom-3 z-30 mb-[env(safe-area-inset-bottom)] rounded-3xl border bg-card/95 shadow-lg backdrop-blur-md md:hidden">
        <div className="grid grid-cols-5 items-end">
          {tabs.map(({ to, label, icon: Icon }) =>
            to === "/recharge" ? (
              <Link key={to} to={to} aria-label={label} className="flex flex-col items-center gap-1 pb-2 text-xs font-semibold text-primary">
                <span className="-mt-6 inline-flex size-14 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-lg ring-4 ring-background"><Icon className="size-6" /></span>
                {label}
              </Link>
            ) : (
              <Link key={to} to={to} className="flex flex-col items-center gap-1 py-2.5 text-xs text-muted-foreground" activeProps={{ className: "!text-primary font-semibold" }}>
                <Icon className="size-5" />
                {label}
              </Link>
            ),
          )}
        </div>
      </nav>
    </div>
  );
}
