import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2.99.1";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Find sessions starting within the next 15 minutes
    const now = new Date();
    const fifteenMinLater = new Date(now.getTime() + 15 * 60 * 1000);

    const { data: upcomingSessions } = await supabase
      .from("sessions")
      .select("*")
      .eq("active", true)
      .gte("start_time", now.toISOString())
      .lte("start_time", fifteenMinLater.toISOString());

    if (!upcomingSessions || upcomingSessions.length === 0) {
      return new Response(JSON.stringify({ message: "No upcoming sessions to remind about" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    // Get all active students
    const { data: students } = await supabase
      .from("students")
      .select("student_code, name")
      .eq("status", "active");

    if (!students || students.length === 0) {
      return new Response(JSON.stringify({ message: "No active students" }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      });
    }

    let totalSent = 0;

    for (const session of upcomingSessions) {
      // Check if reminder already sent for this session
      const { data: existingReminder } = await supabase
        .from("messages")
        .select("id")
        .eq("session_id", session.id)
        .eq("message_type", "reminder")
        .eq("sender_id", "system")
        .maybeSingle();

      if (existingReminder) continue;

      const startTime = new Date(session.start_time);
      const minutesUntil = Math.round((startTime.getTime() - now.getTime()) / 60000);

      // Use AI to generate a friendly reminder
      const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
      let reminderContent = `Your ${session.subject} class in ${session.classroom} starts in ${minutesUntil} minutes. Please be on time!`;

      if (LOVABLE_API_KEY) {
        try {
          const aiResponse = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
            method: "POST",
            headers: {
              Authorization: `Bearer ${LOVABLE_API_KEY}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              model: "google/gemini-2.5-flash-lite",
              messages: [
                {
                  role: "system",
                  content: "Generate a brief, friendly class reminder message (1-2 sentences). Include the subject, room, and time until class starts. Be warm but professional.",
                },
                {
                  role: "user",
                  content: `Subject: ${session.subject}, Room: ${session.classroom}, Starts in: ${minutesUntil} minutes`,
                },
              ],
            }),
          });

          if (aiResponse.ok) {
            const aiData = await aiResponse.json();
            const generated = aiData.choices?.[0]?.message?.content;
            if (generated) reminderContent = generated;
          }
        } catch {
          // Fall back to default message
        }
      }

      // Insert the reminder message
      const { data: msg, error: msgError } = await supabase
        .from("messages")
        .insert({
          sender_id: "system",
          sender_name: "Smart Attendance",
          session_id: session.id,
          subject: `Class Reminder: ${session.subject}`,
          content: reminderContent,
          message_type: "reminder",
          target_type: "class",
          pinned: false,
          sent_at: now.toISOString(),
        })
        .select()
        .single();

      if (msgError) {
        console.error("Failed to create reminder:", msgError);
        continue;
      }

      // Send to all students
      const recipientRows = students.map((s) => ({
        message_id: msg.id,
        recipient_id: s.student_code,
        recipient_name: s.name,
        status: "sent",
      }));

      await supabase.from("message_recipients").insert(recipientRows);
      totalSent += students.length;
    }

    return new Response(JSON.stringify({ message: `Sent ${totalSent} reminders` }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("auto-reminder error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
