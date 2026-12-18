"use client";

import { useEffect, useState } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import { BadgeCheck, MoreHorizontal, Phone, Search, Users as UsersIcon } from "lucide-react";
import { toast } from "sonner";
import type { FunctionReturnType } from "convex/server";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { useCurrentUser } from "@/hooks/use-current-user";
import { errorMessage } from "@/lib/errors";
import { AdminPageHeader } from "../page-header";
import { DataTable, type Column } from "../data-table";
import { EmptyState } from "../empty-state";
import { FilterTabs } from "../filter-tabs";
import { PersonCell } from "../media";
import { ReasonDialog } from "../reason-dialog";
import { ROLE_LABEL, RoleBadge, StatusPill, type Role } from "../status-badge";
import { UserDetail } from "../user-detail";
import { formatCount, formatShortDate, sumCounts } from "../format";

type Row = FunctionReturnType<typeof api.admin.listUsers>["page"][number];
type RoleTab = Role | "all";
const ROLE_TABS: { value: RoleTab; label: string }[] = [
  { value: "all", label: "All" },
  { value: "tenant", label: "Guests" },
  { value: "landlord", label: "Hosts" },
  { value: "admin", label: "Admins" },
];

type Pending =
  | { kind: "role"; user: Row; role: Role }
  | { kind: "suspend"; user: Row }
  | { kind: "unsuspend"; user: Row }
  | null;

export function UsersConsole() {
  const { user: me } = useCurrentUser();
  const [query, setQuery] = useState("");
  const [search, setSearch] = useState("");
  const [role, setRole] = useState<RoleTab>("all");
  const [detailId, setDetailId] = useState<string | null>(null);
  const [pending, setPending] = useState<Pending>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    const t = setTimeout(() => setSearch(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  const overview = useQuery(api.admin.overview);
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.listUsers,
    { search: search || undefined, role: role === "all" ? undefined : role },
    { initialNumItems: 25 }
  );
  const setUserRole = useMutation(api.admin.setUserRole);
  const suspendUser = useMutation(api.admin.suspendUser);
  const unsuspendUser = useMutation(api.admin.unsuspendUser);
  const setVerification = useMutation(api.admin.setVerification);

  const detail = results.find((u) => u._id === detailId) ?? null;
  const detailIsHost = detail?.role === "landlord" || detail?.role === "admin";
  const profile = useQuery(api.users.getPublicProfile, detail && detailIsHost ? { userId: detail._id } : "skip");
  const hostListings = useQuery(api.listings.byLandlordPublic, detail && detailIsHost ? { landlordId: detail._id } : "skip");

  const byRole = overview?.usersByRole;
  const tabs = ROLE_TABS.map((t) => ({
    ...t,
    count: byRole
      ? t.value === "all"
        ? formatCount(sumCounts([byRole.tenant, byRole.landlord, byRole.admin]))
        : formatCount(byRole[t.value])
      : undefined,
  }));

  const isSelf = (u: Row) => !!me && me._id === u._id;

  const toggleVerification = async (u: Row, field: "identityVerified" | "phoneVerified", value: boolean) => {
    setBusy(u._id);
    try {
      await setVerification({ userId: u._id as Id<"users">, [field]: value });
      toast.success(`${field === "identityVerified" ? "Identity" : "Phone"} ${value ? "marked verified" : "verification removed"}`);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const confirmPending = async (reason: string) => {
    if (!pending) return;
    const id = pending.user._id as Id<"users">;
    setBusy(pending.user._id);
    try {
      if (pending.kind === "role") {
        await setUserRole({ userId: id, role: pending.role });
        toast.success(`${pending.user.name} is now ${ROLE_LABEL[pending.role].toLowerCase()}`);
      } else if (pending.kind === "suspend") {
        await suspendUser({ userId: id, reason });
        toast.success(`${pending.user.name} suspended`, {
          description: pending.user.role === "tenant" ? undefined : "Any live listings they host were deactivated.",
        });
      } else {
        await unsuspendUser({ userId: id, reason: reason || undefined });
        toast.success(`${pending.user.name} unsuspended`);
      }
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    } finally {
      setBusy(null);
    }
  };

  const columns: Column<Row>[] = [
    {
      key: "user",
      header: "User",
      skeleton: "w-48",
      cell: (u) => (
        <button
          type="button"
          onClick={() => setDetailId(u._id)}
          className="block max-w-[18rem] rounded-lg text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <PersonCell name={u.name + (isSelf(u) ? " (you)" : "")} email={u.email} avatar={u.avatar} />
        </button>
      ),
    },
    { key: "role", header: "Role", hideBelow: "sm", skeleton: "w-16", cell: (u) => <RoleBadge role={u.role} /> },
    {
      key: "status",
      header: "Status",
      hideBelow: "md",
      cell: (u) => (
        <span className="flex items-center gap-2">
          {u.suspended ? <StatusPill tone="danger">Suspended</StatusPill> : <StatusPill tone="success">Active</StatusPill>}
          {u.identityVerified ? (
            <BadgeCheck className="h-4 w-4 text-primary" aria-label="Identity verified" />
          ) : null}
          {u.phoneVerified ? <Phone className="h-3.5 w-3.5 text-primary" aria-label="Phone verified" /> : null}
        </span>
      ),
    },
    {
      key: "joined",
      header: "Joined",
      hideBelow: "lg",
      cell: (u) => <span className="whitespace-nowrap text-sm text-muted-foreground">{formatShortDate(u.createdAt)}</span>,
    },
    {
      key: "actions",
      header: <span className="sr-only">Actions</span>,
      align: "right",
      skeleton: "w-8",
      cell: (u) => (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="ghost" size="icon" className="press h-11 w-11 sm:h-9 sm:w-9" aria-label={`Actions for ${u.name}`} disabled={busy === u._id}>
              <MoreHorizontal className="h-4 w-4" aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-56">
            <DropdownMenuLabel className="truncate">{u.email}</DropdownMenuLabel>
            <DropdownMenuItem onSelect={() => setDetailId(u._id)}>View details</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuSub>
              <DropdownMenuSubTrigger disabled={isSelf(u)}>Change role</DropdownMenuSubTrigger>
              <DropdownMenuSubContent>
                <DropdownMenuRadioGroup
                  value={u.role}
                  onValueChange={(v) => v !== u.role && setPending({ kind: "role", user: u, role: v as Role })}
                >
                  {(["tenant", "landlord", "admin"] as const).map((r) => (
                    <DropdownMenuRadioItem key={r} value={r}>
                      {ROLE_LABEL[r]}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuSubContent>
            </DropdownMenuSub>
            <DropdownMenuCheckboxItem
              checked={u.identityVerified}
              onCheckedChange={(v) => void toggleVerification(u, "identityVerified", v === true)}
            >
              Identity verified
            </DropdownMenuCheckboxItem>
            <DropdownMenuCheckboxItem
              checked={u.phoneVerified}
              onCheckedChange={(v) => void toggleVerification(u, "phoneVerified", v === true)}
            >
              Phone verified
            </DropdownMenuCheckboxItem>
            <DropdownMenuSeparator />
            {u.suspended ? (
              <DropdownMenuItem onSelect={() => setPending({ kind: "unsuspend", user: u })}>Unsuspend…</DropdownMenuItem>
            ) : (
              <DropdownMenuItem
                disabled={isSelf(u)}
                className="text-destructive focus:text-destructive"
                onSelect={() => setPending({ kind: "suspend", user: u })}
              >
                Suspend…
              </DropdownMenuItem>
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ),
    },
  ];

  const dialog =
    pending?.kind === "role"
      ? {
          title: `Make ${pending.user.name} ${ROLE_LABEL[pending.role].toLowerCase()}?`,
          description:
            pending.role === "admin"
              ? "Admins can moderate listings, manage users and see private data. The change is recorded in the audit log."
              : `Their role changes from ${ROLE_LABEL[pending.user.role].toLowerCase()} to ${ROLE_LABEL[pending.role].toLowerCase()}. Recorded in the audit log.`,
          confirmLabel: "Change role",
          reason: "none" as const,
          destructive: pending.user.role === "admin",
        }
      : pending?.kind === "suspend"
        ? {
            title: `Suspend ${pending.user.name}?`,
            description:
              pending.user.role === "tenant"
                ? "They lose access to their account. The reason is recorded in the audit log."
                : "They lose access and their live listings are taken out of search. Hosts must republish after unsuspension.",
            confirmLabel: "Suspend",
            reason: "required" as const,
            destructive: true,
          }
        : pending?.kind === "unsuspend"
          ? {
              title: `Unsuspend ${pending.user.name}?`,
              description: "They regain access. Listings stay inactive until they republish.",
              confirmLabel: "Unsuspend",
              reason: "optional" as const,
              destructive: false,
            }
          : null;

  return (
    <div className="space-y-5">
      <AdminPageHeader title="Users" description="Search accounts, change roles, verify and suspend." />
      <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
        <FilterTabs id="users" label="Role" tabs={tabs} value={role} onChange={setRole} />
        <div className="relative w-full md:max-w-xs">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search name or email"
            aria-label="Search users by name or email"
            className="h-11 pl-9 md:h-10"
          />
        </div>
      </div>
      {search && !search.includes("@") ? (
        <p className="text-xs text-muted-foreground">
          Name search checks one page at a time. Use Load more to scan further, or enter a full email for an exact match.
        </p>
      ) : null}
      <DataTable
        caption="Users"
        panelId="users-panel"
        columns={columns}
        rows={status === "LoadingFirstPage" ? undefined : results}
        getRowId={(u) => u._id}
        status={status}
        onLoadMore={() => loadMore(25)}
        onRowClick={(u) => setDetailId(u._id)}
        activeRowId={detailId}
        empty={
          <EmptyState
            icon={UsersIcon}
            title={search ? "No users match on this page" : "No users yet"}
            body={search ? "Try a full email address, or load more results." : "Accounts appear here after sign-up."}
            action={
              search && status === "CanLoadMore" ? (
                <Button variant="outline" className="press" onClick={() => loadMore(50)}>
                  Search more
                </Button>
              ) : undefined
            }
          />
        }
      />

      <Sheet open={!!detail} onOpenChange={(o) => !o && setDetailId(null)}>
        <SheetContent side="right" className="flex w-full flex-col gap-0 p-0 sm:max-w-md">
          {detail ? (
            <>
              <SheetHeader className="border-b border-border px-5 py-4 text-left">
                <SheetTitle className="pr-8">User details</SheetTitle>
                <SheetDescription>Account, verification and hosting.</SheetDescription>
              </SheetHeader>
              <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5">
                <UserDetail
                  user={detail}
                  isSelf={isSelf(detail)}
                  hostStats={profile ?? null}
                  listings={hostListings?.map((l) => ({
                    _id: l._id,
                    title: l.title,
                    city: l.city,
                    state: l.state,
                    price: l.price,
                    photo: l.photos[0] ?? null,
                  }))}
                  listingsLoading={detailIsHost && hostListings === undefined}
                  verificationBusy={busy === detail._id}
                  onVerificationChange={(f, v) => void toggleVerification(detail, f, v)}
                />
              </div>
              <div className="flex flex-wrap justify-end gap-2 border-t border-border px-5 py-4">
                {detail.suspended ? (
                  <Button variant="outline" className="press max-sm:h-11" onClick={() => setPending({ kind: "unsuspend", user: detail })}>
                    Unsuspend
                  </Button>
                ) : (
                  <Button
                    variant="outline"
                    className="press text-destructive hover:text-destructive max-sm:h-11"
                    disabled={isSelf(detail)}
                    onClick={() => setPending({ kind: "suspend", user: detail })}
                  >
                    Suspend
                  </Button>
                )}
              </div>
            </>
          ) : null}
        </SheetContent>
      </Sheet>

      {dialog ? (
        <ReasonDialog
          open={!!pending}
          onOpenChange={(o) => !o && setPending(null)}
          title={dialog.title}
          description={dialog.description}
          confirmLabel={dialog.confirmLabel}
          reason={dialog.reason}
          destructive={dialog.destructive}
          reasonLabel={pending?.kind === "suspend" ? "Reason (recorded in the audit log)" : "Note"}
          presets={pending?.kind === "suspend" ? ["Fraud or scam", "Harassment", "Fake listing", "Payment outside the platform", "Spam"] : undefined}
          maxLength={500}
          onConfirm={confirmPending}
        />
      ) : null}
    </div>
  );
}
