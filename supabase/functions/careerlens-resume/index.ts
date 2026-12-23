
import { withSupabase } from "npm:@supabase/server@1";

interface DatabaseWebhookPayload {
  type: string;
  table: string;
  schema: string;
  record: {
    id: number;
    candidate_name: string | null;
    candidate_email: string | null;
    target_role: string | null;
    resume_file_path: string | null;
  };
}

export default {
  fetch: withSupabase({ auth: "secret" }, async (req) => {
    if (req.method !== "POST") {
      return Response.json(
        { error: "Method not allowed" },
        { status: 405 }
      );
    }

    let payload: DatabaseWebhookPayload;

    try {
      payload = await req.json();
    } catch {
      return Response.json(
        { error: "Invalid JSON" },
        { status: 400 }
      );
    }

    if (
      payload.type !== "INSERT" ||
      payload.table !== "resume_analysis" ||
      payload.schema !== "public" ||
      !payload.record?.id ||
      !payload.record?.resume_file_path?.startsWith("uploads/")
    ) {
      return Response.json(
        { error: "Invalid database webhook payload" },
        { status: 400 }
      );
    }

    const n8nUrl = Deno.env.get("N8N_WEBHOOK_URL");
    const n8nSecret = Deno.env.get("N8N_WEBHOOK_SECRET");

    if (!n8nUrl || !n8nSecret) {
      console.error("Missing n8n configuration");
      return Response.json(
        { error: "Webhook configuration is incomplete" },
        { status: 500 }
      );
    }

    try {
      const response = await fetch(n8nUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-careerlens-secret": n8nSecret,
        },
        body: JSON.stringify({
          id: payload.record.id,
          candidate_name: payload.record.candidate_name,
          candidate_email: payload.record.candidate_email,
          target_role: payload.record.target_role,
          resume_file_path: payload.record.resume_file_path,
        }),
      });

      if (!response.ok) {
        console.error("n8n returned status:", response.status);
        return Response.json(
          { error: "Could not forward submission to n8n" },
          { status: 502 }
        );
      }

      return Response.json({ success: true });
    } catch (error) {
      console.error("n8n request failed:", error);
      return Response.json(
        { error: "Failed to contact n8n" },
        { status: 502 }
      );
    }
  }),
};
