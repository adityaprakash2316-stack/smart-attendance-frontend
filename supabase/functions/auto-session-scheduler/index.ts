import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const now = new Date();
    const days = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    const currentDay = days[now.getDay()];
    const currentTime = now.toTimeString().slice(0, 5); // HH:mm

    // Find timetable entries that match now
    const { data: entries } = await supabase
      .from("timetable_entries")
      .select("*")
      .eq("day_of_week", currentDay)
      .eq("is_active", true)
      .lte("start_time", currentTime)
      .gte("end_time", currentTime);

    if (!entries || entries.length === 0) {
      return new Response(JSON.stringify({ message: "No matching entries", created: 0 }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let created = 0;
    for (const entry of entries) {
      // Check if session already exists for this entry today
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);

      const { data: existing } = await supabase
        .from("sessions")
        .select("id")
        .eq("teacher_id", entry.teacher_id)
        .eq("subject", entry.subject)
        .eq("classroom", entry.room)
        .gte("created_at", todayStart.toISOString())
        .limit(1);

      if (existing && existing.length > 0) continue;

      // Create session
      const { error } = await supabase.from("sessions").insert({
        teacher_id: entry.teacher_id,
        subject: entry.subject,
        classroom: entry.room,
        latitude: entry.latitude || 0,
        longitude: entry.longitude || 0,
        radius_meters: entry.radius_meters || 50,
        active: true,
      });

      if (!error) created++;
    }

    return new Response(JSON.stringify({ message: `Created ${created} sessions`, created }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
