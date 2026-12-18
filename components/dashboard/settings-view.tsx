"use client";

import { useState } from "react";
import { useMutation, useQuery } from "convex/react";
import { useClerk } from "@clerk/nextjs";
import { ArrowLeftRight, KeyRound, Loader2, Mail, MessageSquareText, Pencil, Plus, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { useCurrentUser } from "@/hooks/use-current-user";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Skeleton } from "@/components/ui/skeleton";
import { SITE } from "@/lib/site";
import { errorMessage } from "@/lib/errors";
import { ConfirmDialog } from "./confirm-dialog";
import { useRoleSwitch } from "./role-switcher";
import { DashboardPageSkeleton } from "./states";
import { PageContainer, PageHeader, SectionCard } from "./ui";

export interface QuickReply {
  _id: string;
  title: string;
  body: string;
}

export function NotificationsCard({ enabled, onToggle }: { enabled: boolean; onToggle: (on: boolean) => void }) {
  return (
    <SectionCard title="Notifications">
      <label htmlFor="email-notifs" className="flex min-h-[52px] cursor-pointer items-center justify-between gap-4">
        <span>
          <span className="block text-sm font-medium text-foreground">Email notifications</span>
          <span className="block text-sm text-muted-foreground">Messages, reservation updates and reviews. In-app notifications are always on.</span>
        </span>
        <Switch id="email-notifs" checked={enabled} onCheckedChange={onToggle} className="pop" data-active={enabled} />
      </label>
    </SectionCard>
  );
}

function ReplyEditor({
  initial,
  onCancel,
  onSave,
}: {
  initial?: QuickReply;
  onCancel: () => void;
  onSave: (title: string, body: string) => Promise<void>;
}) {
  const [title, setTitle] = useState(initial?.title ?? "");
  const [body, setBody] = useState(initial?.body ?? "");
  const [saving, setSaving] = useState(false);
  const id = initial?._id ?? "new";
  return (
    <form
      className="space-y-3 rounded-xl border border-border bg-muted/30 p-4"
      onSubmit={async (e) => {
        e.preventDefault();
        if (!title.trim() || !body.trim()) return void toast.error("Add a title and a message.");
        setSaving(true);
        try {
          await onSave(title.trim(), body.trim());
        } finally {
          setSaving(false);
        }
      }}
    >
      <div className="space-y-1.5">
        <Label htmlFor={`qr-title-${id}`}>Title</Label>
        <Input id={`qr-title-${id}`} value={title} maxLength={80} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Parking details" className="h-11" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`qr-body-${id}`}>Message</Label>
        <Textarea id={`qr-body-${id}`} value={body} maxLength={2000} rows={4} onChange={(e) => setBody(e.target.value)} />
      </div>
      <div className="flex justify-end gap-2">
        <Button type="button" variant="ghost" className="press h-10" onClick={onCancel} disabled={saving}>
          Cancel
        </Button>
        <Button type="submit" className="press h-10 gap-2" disabled={saving}>
          {saving && <Loader2 className="h-4 w-4 animate-spin" aria-hidden />}
          Save reply
        </Button>
      </div>
    </form>
  );
}

export function QuickRepliesManager({
  items,
  onCreate,
  onUpdate,
  onRemove,
}: {
  items: QuickReply[] | undefined;
  onCreate: (title: string, body: string) => Promise<void>;
  onUpdate: (id: string, title: string, body: string) => Promise<void>;
  onRemove: (id: string) => Promise<void>;
}) {
  const [editing, setEditing] = useState<string | "new" | null>(null);
  const [toDelete, setToDelete] = useState<QuickReply | null>(null);
  const atMax = (items?.length ?? 0) >= 30;
  return (
    <SectionCard
      title="Quick replies"
      description="Saved messages you can insert in any conversation."
      action={
        editing !== "new" && (
          <Button size="sm" variant="outline" className="press h-10 gap-1.5" disabled={atMax || items === undefined} onClick={() => setEditing("new")}>
            <Plus className="h-4 w-4" aria-hidden /> Add
          </Button>
        )
      }
    >
      <div className="space-y-3">
        {editing === "new" && (
          <ReplyEditor
            onCancel={() => setEditing(null)}
            onSave={async (t, b) => {
              await onCreate(t, b);
              setEditing(null);
            }}
          />
        )}
        {items === undefined ? (
          <Skeleton className="h-16" />
        ) : items.length === 0 && editing !== "new" ? (
          <div className="flex items-center gap-3 py-2">
            <MessageSquareText className="h-5 w-5 shrink-0 text-muted-foreground" aria-hidden />
            <p className="text-sm text-muted-foreground">No quick replies yet. Add answers you send often, like check-in or parking details.</p>
          </div>
        ) : (
          <ul className="divide-y divide-border">
            {items.map((r) =>
              editing === r._id ? (
                <li key={r._id} className="py-3">
                  <ReplyEditor
                    initial={r}
                    onCancel={() => setEditing(null)}
                    onSave={async (t, b) => {
                      await onUpdate(r._id, t, b);
                      setEditing(null);
                    }}
                  />
                </li>
              ) : (
                <li key={r._id} className="flex items-start gap-3 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-foreground">{r.title}</p>
                    <p className="line-clamp-2 text-sm text-muted-foreground">{r.body}</p>
                  </div>
                  <Button size="icon" variant="ghost" className="press h-10 w-10" aria-label={`Edit ${r.title}`} onClick={() => setEditing(r._id)}>
                    <Pencil className="h-4 w-4" aria-hidden />
                  </Button>
                  <Button
                    size="icon"
                    variant="ghost"
                    className="press h-10 w-10 text-muted-foreground hover:text-destructive"
                    aria-label={`Delete ${r.title}`}
                    onClick={() => setToDelete(r)}
                  >
                    <Trash2 className="h-4 w-4" aria-hidden />
                  </Button>
                </li>
              )
            )}
          </ul>
        )}
      </div>
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(o) => !o && setToDelete(null)}
        title="Delete this quick reply?"
        description={toDelete?.title}
        onConfirm={async () => {
          if (toDelete) await onRemove(toDelete._id);
        }}
      />
    </SectionCard>
  );
}

export function RoleCard({ role, pending, onSwitch }: { role: "tenant" | "landlord" | "admin"; pending?: boolean; onSwitch: () => void }) {
  return (
    <SectionCard title="Account mode">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-muted-foreground">
          {role === "admin"
            ? "Admin accounts have both hosting and admin tools."
            : role === "landlord"
              ? "You're hosting. Switch to traveling to see trips and saved homes first."
              : "You're traveling. Switch to hosting to list a place and manage reservations."}
        </p>
        {role !== "admin" && (
          <Button variant="outline" className="press h-11 shrink-0 gap-2" disabled={pending} onClick={onSwitch}>
            {pending ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <ArrowLeftRight className="h-4 w-4" aria-hidden />}
            {role === "landlord" ? "Switch to traveling" : "Switch to hosting"}
          </Button>
        )}
      </div>
    </SectionCard>
  );
}

export function AccountCard({ onManage }: { onManage?: () => void }) {
  const subject = encodeURIComponent(`Account deletion request (${SITE.name})`);
  return (
    <SectionCard title="Account">
      <ul className="divide-y divide-border">
        <li className="flex flex-col gap-3 py-3 first:pt-0 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <span className="block text-sm font-medium text-foreground">Email, password and sign-in</span>
            <span className="block text-sm text-muted-foreground">Managed by our sign-in provider.</span>
          </span>
          <Button variant="outline" className="press h-11 shrink-0 gap-2" onClick={onManage} disabled={!onManage}>
            <KeyRound className="h-4 w-4" aria-hidden /> Manage sign-in
          </Button>
        </li>
        <li className="flex flex-col gap-3 py-3 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
          <span>
            <span className="block text-sm font-medium text-foreground">Delete your account</span>
            <span className="block text-sm text-muted-foreground">
              Email our privacy team from your account address. We confirm by email before anything is deleted.
            </span>
          </span>
          <Button asChild variant="outline" className="press h-11 shrink-0 gap-2 text-destructive hover:text-destructive">
            <a href={`mailto:${SITE.emails.privacy}?subject=${subject}`}>
              <Mail className="h-4 w-4" aria-hidden /> Request deletion
            </a>
          </Button>
        </li>
      </ul>
    </SectionCard>
  );
}

export function MySettings() {
  const { user } = useCurrentUser();
  const clerk = useClerk();
  const setPrefs = useMutation(api.users.updateNotificationPrefs);
  const replies = useQuery(api.quickReplies.list, user ? {} : "skip");
  const create = useMutation(api.quickReplies.create);
  const update = useMutation(api.quickReplies.update);
  const remove = useMutation(api.quickReplies.remove);
  const { switchTo, pending } = useRoleSwitch();

  if (!user) return <DashboardPageSkeleton stats={0} />;

  const wrap = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      toast.success(ok);
    } catch (e) {
      toast.error(errorMessage(e));
      throw e;
    }
  };

  return (
    <PageContainer className="max-w-3xl">
      <PageHeader title="Settings" description="Notifications, saved replies and your account." />
      <NotificationsCard
        enabled={user.emailNotifications !== false}
        onToggle={(on) => void wrap(() => setPrefs({ emailNotifications: on }), on ? "Email notifications on" : "Email notifications off").catch(() => {})}
      />
      <QuickRepliesManager
        items={replies}
        onCreate={(title, body) => wrap(() => create({ title, body }), "Quick reply saved")}
        onUpdate={(id, title, body) => wrap(() => update({ id: id as Id<"quickReplies">, title, body }), "Quick reply updated")}
        onRemove={(id) => wrap(() => remove({ id: id as Id<"quickReplies"> }), "Quick reply deleted")}
      />
      <RoleCard role={user.role} pending={pending} onSwitch={() => switchTo(user.role === "landlord" ? "tenant" : "landlord")} />
      <AccountCard onManage={() => clerk.openUserProfile()} />
    </PageContainer>
  );
}
