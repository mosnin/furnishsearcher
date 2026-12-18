import { authClient } from "@/lib/auth-client";
import type { QaAuthUser } from "./fixtures";

type SessionValue = {
  data: unknown;
  error: unknown;
  isPending: boolean;
  isRefetching: boolean;
  refetch?: unknown;
};
type SessionAtom = {
  get(): SessionValue;
  set(value: SessionValue): void;
  listen(listener: (value: SessionValue) => void): () => void;
};

const sessionAtom = () =>
  (authClient.$store.atoms as unknown as { session: SessionAtom }).session;

/**
 * Seeds Better Auth's client session store (what `authClient.useSession()` reads)
 * with the fixture's user, and keeps it there: the store still tries
 * `/api/auth/get-session`, which fails without a backend, and a 401 would clear
 * it. Returns the function that stops holding the seed.
 */
export function seedQaSession(user: QaAuthUser): () => void {
  const atom = sessionAtom();
  const now = new Date("2026-12-01T12:00:00.000Z");
  const data = {
    user: {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image ?? null,
      emailVerified: user.emailVerified ?? true,
      createdAt: now,
      updatedAt: now,
    },
    session: {
      id: `qa-session-${user.id}`,
      userId: user.id,
      token: "qa-session-token",
      expiresAt: new Date(Date.now() + 7 * 24 * 60 * 60 * 1000),
      createdAt: now,
      updatedAt: now,
      ipAddress: null,
      userAgent: "qa-fixtures",
    },
  };
  const seed = () =>
    atom.set({
      ...atom.get(),
      data,
      error: null,
      isPending: false,
      isRefetching: false,
    });
  seed();
  return atom.listen((value) => {
    if (value.data !== data || value.isPending) seed();
  });
}

/** Marks the visitor as signed out, also after a failed session fetch. */
export function seedQaSignedOut(): () => void {
  const atom = sessionAtom();
  const seed = () =>
    atom.set({
      ...atom.get(),
      data: null,
      error: null,
      isPending: false,
      isRefetching: false,
    });
  seed();
  return atom.listen((value) => {
    if (value.data !== null || value.isPending) seed();
  });
}
