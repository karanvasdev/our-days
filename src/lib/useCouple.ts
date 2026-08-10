"use client";

// Shared hook: loads current user, couple, and partner profile.
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import type { Couple, Profile } from "@/lib/types";

export function useCouple() {
  const router = useRouter();
  const [userId, setUserId] = useState<string | null>(null);
  const [couple, setCouple] = useState<Couple | null>(null);
  const [me, setMe] = useState<Profile | null>(null);
  const [partner, setPartner] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return router.replace("/login");
      setUserId(user.id);

      const { data: c } = await supabase
        .from("couples")
        .select("*")
        .or(`user_1.eq.${user.id},user_2.eq.${user.id}`)
        .maybeSingle();
      if (!c) return router.replace("/onboarding");
      setCouple(c as Couple);

      const partnerId = c.user_1 === user.id ? c.user_2 : c.user_1;
      const { data: profiles } = await supabase
        .from("profiles")
        .select("*")
        .in("id", partnerId ? [user.id, partnerId] : [user.id]);
      for (const p of profiles ?? []) {
        if (p.id === user.id) setMe(p as Profile);
        else setPartner(p as Profile);
      }
      setLoading(false);
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return { userId, couple, me, partner, loading };
}
