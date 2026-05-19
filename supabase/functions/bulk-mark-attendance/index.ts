import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { session_id, records, action } = await req.json();
    // records: [{ student_id, student_name, status }]
    // action: "mark_present" | "mark_absent" | "override"

    if (!session_id || !records || !Array.isArray(records)) {
      return new Response(JSON.stringify({ error: "Missing session_id or records array" }), {
        status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    // Get session
    const { data: session, error: sesErr } = await supabase.from("sessions").select("*").eq("id", session_id).single();
    if (sesErr || !session) {
      return new Response(JSON.stringify({ error: "Session not found" }), {
        status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    const results: any[] = [];

    for (const rec of records) {
      if (action === "override") {
        // Teacher override — update existing record
        const { data, error } = await supabase
          .from("attendance_records")
          .update({
            final_status: rec.status === "present" ? "FINAL_PRESENT" : "INVALID",
            status: rec.status === "present" ? "present" : "absent",
            verified: rec.status === "present",
          })
          .eq("session_id", session_id)
          .eq("student_id", rec.student_id)
          .select();
        results.push({ student_id: rec.student_id, success: !error, data, error: error?.message });
      } else {
        // Bulk insert new attendance
        const isPresent = action === "mark_present" || rec.status === "present";
        const { data, error } = await supabase
          .from("attendance_records")
          .insert({
            session_id,
            student_id: rec.student_id,
            student_name: rec.student_name,
            latitude: session.latitude,
            longitude: session.longitude,
            distance_meters: 0,
            status: isPresent ? "present" : "absent",
            verified: isPresent,
            trust_score: isPresent ? 100 : 0,
            final_status: isPresent ? "FINAL_PRESENT" : "INVALID",
            subject: session.subject || "",
            gps_score: isPresent ? 30 : 0,
            wifi_score: isPresent ? 25 : 0,
            device_score: isPresent ? 15 : 0,
          })
          .select();
        results.push({ student_id: rec.student_id, success: !error, data, error: error?.message });
      }
    }

    return new Response(JSON.stringify({ success: true, results }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
