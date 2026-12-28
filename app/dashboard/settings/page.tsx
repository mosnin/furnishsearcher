"use client";

import { previewOnly } from "@/lib/preview-services";
import { Bell, ShieldCheck } from "@phosphor-icons/react";
import {
  ActionLink,
  PageHeader,
  Panel,
  Widget,
} from "@/components/ui-system/primitives";
import { useCurrentAccount } from "@/components/auth/use-account";
import { MessageEmailSettings } from "@/components/message-email-settings";
import { LeadEmailPreferences } from "@/components/lead-email-preferences";
import { NOTIFICATIONS_HREF } from "@/components/dashboard/navigation";
import "@/components/dashboard/shell.css";

/**
 * Notification settings. The email controls are the existing components
 * (also shown on the profile and tenant requests pages); this page gathers
 * them in one place and does not change how they work.
 */
export default function SettingsPage() {
  const user = useCurrentAccount();
  return (
    <div className="ds-page">
      <PageHeader
        title="Settings"
        description="Choose how Getaway keeps you up to date."
      />
      <div className="settings-stack">
        <Widget
          title="In-app notifications"
          description="Shown in the bell at the top of every page."
        >
          <div className="ds-widget-body">
            <p className="settings-copy">
              Updates about your conversations, stays and listings arrive in
              the bell and on your notifications page. They stay there until
              you open them or mark them as read.
            </p>
            <ActionLink href={NOTIFICATIONS_HREF}>
              <Bell size={14} /> Open notifications
            </ActionLink>
          </div>
        </Widget>
        {!previewOnly && (
          <Panel className="settings-embed">
            <MessageEmailSettings />
          </Panel>
        )}
        {!previewOnly && user?.role === "landlord" && (
          <Panel className="settings-embed">
            <LeadEmailPreferences />
          </Panel>
        )}
        <Widget
          title="Sign-in and security"
          description="Your sign-in email, password and active sessions."
        >
          <div className="ds-widget-body">
            <ActionLink href="/account/security">
              <ShieldCheck size={14} /> Manage sign-in
            </ActionLink>
          </div>
        </Widget>
      </div>
    </div>
  );
}
