"use client";
import { useRef, useState } from "react";
import { useMutation, usePaginatedQuery } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { FunctionReturnType } from "convex/server";
import type { AccountRole } from "@/lib/dashboard-access";
import {
  PageHeader,
  Panel,
  Input,
  SelectField,
  Button,
  ActionLink,
  Modal,
  Empty,
} from "@/components/ui-system/primitives";
import {
  AccountState,
  DirectoryFoot,
  Textarea,
  formatDateTime,
  roleLabels,
} from "@/components/admin/admin-ui";
import { formatDate } from "@/lib/utils";
import { useCurrentAccount } from "@/components/auth/use-account";
import { errorMessage } from "@/lib/errors";
import { toast } from "sonner";

type Account = FunctionReturnType<typeof api.admin.users>["page"][number];
type StatusFilter = "all" | "active" | "suspended";
const roles = [
  { value: "tenant", label: "Traveler" },
  { value: "landlord", label: "Property owner" },
  { value: "admin", label: "Platform admin" },
];
const statuses = [
  { value: "all", label: "Any status" },
  { value: "active", label: "Active" },
  { value: "suspended", label: "Suspended" },
];
const blank = { role: "all", status: "all" as StatusFilter, search: "" };

export default function AdminUsers() {
  const caller = useCurrentAccount();
  const [draft, setDraft] = useState(blank),
    [filter, setFilter] = useState(blank);
  const { results, status, loadMore } = usePaginatedQuery(
    api.admin.users,
    caller?.role === "admin"
      ? {
          role: filter.role as AccountRole | "all",
          status: filter.status,
          search: filter.search,
        }
      : "skip",
    { initialNumItems: 20 },
  );
  const update = useMutation(api.adminAccounts.update),
    suspend = useMutation(api.admin.suspendUser),
    unsuspend = useMutation(api.admin.unsuspendUser);
  const [selected, setSelected] = useState<Account | null>(null),
    [mode, setMode] = useState<"edit" | "suspend" | "unsuspend">("edit"),
    [name, setName] = useState(""),
    [role, setRole] = useState<AccountRole>("tenant"),
    [reason, setReason] = useState(""),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const focus = useRef<HTMLElement | null>(null);
  const more = status === "CanLoadMore" || status === "LoadingMore";
  const emailSearch = filter.search.includes("@");

  function open(account: Account, next: typeof mode, target: HTMLElement) {
    focus.current = target;
    setSelected(account);
    setMode(next);
    setName(account.name);
    setRole(account.role);
    setReason("");
    setError("");
  }
  async function submit() {
    if (!selected || busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "edit") {
        await update({ userId: selected.id, name, role });
        toast.success("Account saved");
      } else if (mode === "suspend") {
        const result = await suspend({ userId: selected.id, reason });
        toast.success(
          `Account suspended. ${result.sessionsRevoked === 1 ? "1 sign-in session" : `${result.sessionsRevoked} sign-in sessions`} ended.`,
        );
      } else {
        await unsuspend({ userId: selected.id });
        toast.success("Suspension lifted");
      }
      setSelected(null);
    } catch (e) {
      setError(errorMessage(e, "Could not update this account."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="ds-page">
      <PageHeader
        title="User accounts"
        description="Change account types, suspend accounts that break the rules and lift suspensions."
        action={
          <ActionLink href="/dashboard/admin/audit?type=users">
            Audit log
          </ActionLink>
        }
      />
      <Panel>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setFilter({ ...draft, search: draft.search.trim() });
          }}
        >
          <div className="ds-admin-filters">
            <label className="ds-field ds-field--grow">
              Find an account
              <Input
                value={draft.search}
                maxLength={120}
                placeholder="Name, or a full email address"
                onChange={(e) => setDraft({ ...draft, search: e.target.value })}
              />
            </label>
            <SelectField
              label="Account type"
              value={draft.role}
              onValueChange={(role) => setDraft({ ...draft, role })}
              options={[{ value: "all", label: "All account types" }, ...roles]}
            />
            <SelectField
              label="Status"
              value={draft.status}
              onValueChange={(value) =>
                setDraft({ ...draft, status: value as StatusFilter })
              }
              options={statuses}
            />
            <div className="ds-admin-actions">
              <Button
                variant="secondary"
                onClick={() => {
                  setDraft(blank);
                  setFilter(blank);
                }}
              >
                Clear
              </Button>
              <Button type="submit">Search</Button>
            </div>
          </div>
        </form>
        {status === "LoadingFirstPage" ? (
          <Empty title="Loading accounts…" />
        ) : !results.length ? (
          <Empty
            title={more ? "No matches on this page" : "No matching accounts"}
          >
            {more
              ? "Name searches look through accounts a page at a time. Load more to keep searching."
              : emailSearch
                ? "No account uses exactly this email address."
                : "Adjust the filters and search again."}
          </Empty>
        ) : (
          <div
            className="ds-table-wrap"
            tabIndex={0}
            role="region"
            aria-label="User accounts"
          >
            <table className="ds-table ds-admin-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Type</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th>
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {results.map((account) => {
                  const self = account.id === caller?._id;
                  return (
                    <tr key={account.id}>
                      <td>
                        <strong>{account.name}</strong>
                        <small>{account.email}</small>
                      </td>
                      <td>{roleLabels[account.role]}</td>
                      <td>
                        <AccountState
                          offboarded={account.offboarded}
                          suspendedAt={account.suspendedAt}
                        />
                        {account.suspendedAt !== undefined && (
                          <small>Since {formatDate(account.suspendedAt)}</small>
                        )}
                      </td>
                      <td>{formatDate(account.createdAt)}</td>
                      <td>
                        <div className="ds-row-actions">
                          <Button
                            variant="secondary"
                            disabled={account.offboarded}
                            onClick={(e) =>
                              open(account, "edit", e.currentTarget)
                            }
                            aria-label={`Edit ${account.name}`}
                          >
                            Edit
                          </Button>
                          {account.suspendedAt !== undefined ? (
                            <Button
                              variant="secondary"
                              disabled={account.offboarded}
                              onClick={(e) =>
                                open(account, "unsuspend", e.currentTarget)
                              }
                              aria-label={`Lift suspension of ${account.name}`}
                            >
                              Lift suspension
                            </Button>
                          ) : (
                            <Button
                              variant="secondary"
                              disabled={
                                account.offboarded ||
                                self ||
                                account.role === "admin"
                              }
                              onClick={(e) =>
                                open(account, "suspend", e.currentTarget)
                              }
                              aria-label={`Suspend ${account.name}`}
                            >
                              Suspend
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <DirectoryFoot
          status={status}
          loaded={results.length}
          noun={results.length === 1 ? "account" : "accounts"}
          onMore={() => loadMore(20)}
          more="Search more accounts"
        />
      </Panel>
      <Modal
        open={!!selected}
        onOpenChange={(next) => {
          if (!next && !busy) setSelected(null);
        }}
        title={
          mode === "edit"
            ? "Edit account"
            : mode === "suspend"
              ? `Suspend ${selected?.name ?? "account"}`
              : `Lift suspension of ${selected?.name ?? "account"}`
        }
        description={selected?.email}
        finalFocus={focus}
      >
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <div className="ds-dialog-body ds-workshop-form">
            {mode === "edit" && (
              <>
                <label className="ds-field">
                  Display name
                  <Input
                    required
                    maxLength={120}
                    value={name}
                    disabled={busy}
                    onChange={(e) => setName(e.target.value)}
                  />
                </label>
                <SelectField
                  label="Account type"
                  value={role}
                  onValueChange={(value) => setRole(value as AccountRole)}
                  options={
                    selected?.id === caller?._id
                      ? roles.filter((r) => r.value === "admin")
                      : roles
                  }
                />
                {selected?.id === caller?._id && (
                  <p className="ds-caption">
                    Another platform admin must change your admin account type.
                  </p>
                )}
              </>
            )}
            {mode === "suspend" && (
              <>
                <p className="ds-caption">
                  The account is signed out everywhere and cannot sign in or act
                  until you lift the suspension. Its listings stop showing to
                  travelers. The reason is kept in the audit log.
                </p>
                <label className="ds-field">
                  Reason
                  <Textarea
                    required
                    minLength={3}
                    maxLength={500}
                    value={reason}
                    disabled={busy}
                    placeholder="For example: repeated off-platform payment requests (case 1482)"
                    onChange={(e) => setReason(e.target.value)}
                  />
                </label>
              </>
            )}
            {mode === "unsuspend" && selected?.suspendedAt !== undefined && (
              <>
                <dl className="ds-admin-facts">
                  <dt>Suspended</dt>
                  <dd>{formatDateTime(selected.suspendedAt)}</dd>
                  <dt>Reason</dt>
                  <dd>{selected.suspendedReason || "Not recorded"}</dd>
                </dl>
                <p className="ds-caption">
                  The person can sign in again. Listings that still meet every
                  publication requirement show to travelers again.
                </p>
              </>
            )}
            {error && (
              <p role="alert" className="ds-admin-alert">
                {error}
              </p>
            )}
          </div>
          <footer className="ds-dialog-footer">
            <Button
              variant="secondary"
              disabled={busy}
              onClick={() => setSelected(null)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              variant={mode === "suspend" ? "danger" : "primary"}
              disabled={
                busy || (mode === "suspend" && reason.trim().length < 3)
              }
            >
              {busy
                ? "Saving…"
                : mode === "edit"
                  ? "Save account"
                  : mode === "suspend"
                    ? "Suspend account"
                    : "Lift suspension"}
            </Button>
          </footer>
        </form>
      </Modal>
    </div>
  );
}
