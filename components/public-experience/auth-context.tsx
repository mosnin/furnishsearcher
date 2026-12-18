"use client";
import { createContext, useContext, useState } from "react";
import { Modal } from "@/components/ui-system/primitives";
import { AuthForm } from "@/components/auth/auth-form";

const Context = createContext<(returnTo?: string) => void>(() => {});

export function PublicAuthProvider({ children }: { children: React.ReactNode }) {
  const [open, setOpen] = useState(false);
  const [returnTo, setReturnTo] = useState<string>();
  return (
    <Context.Provider
      value={(path) => {
        setReturnTo(path ?? window.location.pathname + window.location.search);
        setOpen(true);
      }}
    >
      {children}
      <Modal
        open={open}
        onOpenChange={setOpen}
        title="Log in or sign up"
        className="w-auth-dialog"
      >
        {open ? (
          <AuthForm
            mode="modal"
            returnTo={returnTo}
            onDone={() => setOpen(false)}
          />
        ) : null}
      </Modal>
    </Context.Provider>
  );
}

export const usePublicAuth = () => useContext(Context);
