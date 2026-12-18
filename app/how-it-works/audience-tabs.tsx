"use client";

import { useEffect, useState, type ReactNode } from "react";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

type Audience = "guests" | "hosts";

/** Guests / hosts switch. `#hosts` or `#guests` in the URL selects a tab. */
export function AudienceTabs({ guests, hosts }: { guests: ReactNode; hosts: ReactNode }) {
  const [tab, setTab] = useState<Audience>("guests");
  useEffect(() => {
    const sync = () => {
      const h = window.location.hash.replace("#", "");
      if (h === "hosts" || h === "guests") setTab(h);
    };
    sync();
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return (
    <Tabs value={tab} onValueChange={(v) => setTab(v as Audience)}>
      <TabsList className="h-12 w-full max-w-sm">
        <TabsTrigger value="guests" className="press h-10 flex-1 text-sm">
          For guests
        </TabsTrigger>
        <TabsTrigger value="hosts" className="press h-10 flex-1 text-sm">
          For hosts
        </TabsTrigger>
      </TabsList>
      <TabsContent value="guests" className="mt-6">
        {guests}
      </TabsContent>
      <TabsContent value="hosts" className="mt-6">
        {hosts}
      </TabsContent>
    </Tabs>
  );
}
