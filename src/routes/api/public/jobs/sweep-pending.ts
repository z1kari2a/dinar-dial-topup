import { createFileRoute } from "@tanstack/react-router";
import { authenticateCronRequest } from "@/integrations/supabase/cron-auth";

export const Route = createFileRoute("/api/public/jobs/sweep-pending")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const authFailure = await authenticateCronRequest(request);
        if (authFailure) return authFailure;
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sweepPending } = await import("@/lib/sofizpay.server");
        const result = await sweepPending(supabaseAdmin);
        return Response.json({ ok: true, ...result });
      },
    },
  },
});
