"use client";
import { useEffect, useState } from "react";
import { useQuery, useMutation } from "convex/react";
import { api } from "@/convex/_generated/api";
import type { Id } from "@/convex/_generated/dataModel";
import { Button, Input, Modal } from "@/components/ui-system/primitives";
import { toast } from "sonner";
import { GearSix } from "@phosphor-icons/react";
import { errorMessage } from "@/lib/errors";
export function MessageComposerTools({
  draft,
  setDraft,
  disabled,
}: {
  draft: string;
  setDraft: (value: string) => void;
  disabled?: boolean;
}) {
  const settings = useQuery(api.messageTemplates.getSettings, {});
  const save = useMutation(api.messageTemplates.save),
    remove = useMutation(api.messageTemplates.remove),
    saveSignature = useMutation(api.messageTemplates.saveSignature);
  const [open, setOpen] = useState(false),
    [editing, setEditing] = useState<Id<"messageTemplates"> | undefined>();
  const [name, setName] = useState(""),
    [body, setBody] = useState(""),
    [signature, setSignature] = useState(""),
    [busy, setBusy] = useState(false);
  useEffect(() => {
    if (open && settings) setSignature(settings.signature);
  }, [open, settings?.signature]);
  async function perform(action: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await action();
      toast.success(success);
    } catch (err) {
      toast.error(errorMessage(err, "Unable to save."));
    } finally {
      setBusy(false);
    }
  }
  const clearEditor = () => {
    setEditing(undefined);
    setName("");
    setBody("");
  };
  return (
    <div className="ds-composer-tools">
      <label className="sr-only" htmlFor="message-template">
        Insert a saved template
      </label>
      <select
        id="message-template"
        className="ds-composer-select"
        disabled={disabled || !settings?.templates.length}
        value=""
        onChange={(e) => {
          const template = settings?.templates.find(
            (t) => t._id === e.target.value,
          );
          if (!template) return;
          if (
            draft.trim() &&
            !window.confirm("Replace your current draft with this template?")
          )
            return;
          setDraft(template.body);
        }}
      >
        <option value="">Insert template</option>
        {settings?.templates.map((t) => (
          <option key={t._id} value={t._id}>
            {t.name}
          </option>
        ))}
      </select>
      <Button
        variant="secondary"
        disabled={disabled || !settings?.signature}
        onClick={() => {
          const next = [draft.trimEnd(), settings?.signature]
            .filter(Boolean)
            .join("\n\n");
          if (next.length > 2000) {
            toast.error(
              "The message and signature must fit within 2,000 characters.",
            );
            return;
          }
          setDraft(next);
        }}
      >
        Add signature
      </Button>
      <Button
        variant="ghost"
        onClick={() => setOpen(true)}
        aria-label="Manage templates and signature"
      >
        <GearSix size={14} aria-hidden="true" />
        <span className="ds-wide-only">Manage</span>
      </Button>
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Templates and signature"
        description="Save up to ten reusable messages. Inserting a template replaces the draft; your signature is added only when you choose it."
      >
        <div className="ds-dialog-body ds-messaging-dialog">
          {!!settings?.templates.length && (
            <ul className="ds-template-list">
              {settings.templates.map((t) => (
                <li key={t._id}>
                  <span>{t.name}</span>
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() => {
                      setEditing(t._id);
                      setName(t.name);
                      setBody(t.body);
                    }}
                  >
                    Edit
                  </Button>
                  <Button
                    variant="ghost"
                    disabled={busy}
                    onClick={() => {
                      if (window.confirm(`Delete template “${t.name}”?`))
                        perform(async () => {
                          await remove({ id: t._id });
                          if (editing === t._id) clearEditor();
                        }, "Template deleted");
                    }}
                  >
                    Delete
                  </Button>
                </li>
              ))}
            </ul>
          )}
          <form
            className="ds-form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              perform(async () => {
                await save({ id: editing, name, body });
                clearEditor();
              }, "Template saved");
            }}
          >
            <h3>
              {editing
                ? "Edit template"
                : `New template (${settings?.templates.length ?? 0}/10)`}
            </h3>
            <label className="ds-field" htmlFor="template-name">
              Name
              <Input
                id="template-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                required
                maxLength={80}
              />
            </label>
            <label className="ds-field" htmlFor="template-body">
              Message
              <textarea
                id="template-body"
                className="ds-textarea"
                value={body}
                onChange={(e) => setBody(e.target.value)}
                required
                maxLength={2000}
                rows={4}
              />
            </label>
            <div className="ds-search-actions">
              <Button
                type="submit"
                disabled={
                  busy || (!editing && (settings?.templates.length ?? 0) >= 10)
                }
              >
                Save template
              </Button>
              {editing && (
                <Button variant="ghost" onClick={clearEditor}>
                  Cancel editing
                </Button>
              )}
            </div>
          </form>
          <form
            className="ds-form-stack"
            onSubmit={(e) => {
              e.preventDefault();
              perform(() => saveSignature({ signature }), "Signature saved");
            }}
          >
            <label className="ds-field" htmlFor="message-signature">
              Your signature
              <textarea
                id="message-signature"
                className="ds-textarea"
                value={signature}
                onChange={(e) => setSignature(e.target.value)}
                maxLength={500}
                rows={3}
              />
            </label>
            <p className="ds-caption">Clear and save to remove your signature.</p>
            <div className="ds-search-actions">
              <Button type="submit" disabled={busy}>
                Save signature
              </Button>
            </div>
          </form>
        </div>
      </Modal>
    </div>
  );
}
