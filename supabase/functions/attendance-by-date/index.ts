import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const { date, student_id } = await req.json();
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    let query = supabase.from("attendance_records").select("*").order("check_in_time", { ascending: false });

    if (date) {
      const startOfDay = `${date}T00:00:00.000Z`;
      const endOfDay = `${date}T23:59:59.999Z`;
      query = query.gte("check_in_time", startOfDay).lte("check_in_time", endOfDay);
    }

    if (student_id) {
      query = query.eq("student_id", student_id);
    }

    const { data, error } = await query.limit(500);
    if (error) throw error;

    // Compute summary
    const total = data?.length || 0;
    const present = data?.filter((r: any) =>
      r.final_status === "FINAL_PRESENT" || (r.final_status === "TEMPORARY_PRESENT" && (r.trust_score || 0) >= 70)
    ).length || 0;
    const absent = total - present;

    return new Response(JSON.stringify({
      records: data || [],
      summary: { total, present, absent, percentage: total > 0 ? Math.round((present / total) * 100) : 0 },
    }), { headers: { ...corsHeaders, "Content-Type": "application/json" } });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
