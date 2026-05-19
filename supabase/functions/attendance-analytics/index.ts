import { serve } from "https://deno.land/std@0.168.0/http/server.ts";
import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  try {
    const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
    const supabaseKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const supabase = createClient(supabaseUrl, supabaseKey);

    // Fetch all attendance records with session info
    const { data: records, error: recErr } = await supabase
      .from("attendance_records")
      .select("*")
      .order("check_in_time", { ascending: false })
      .limit(1000);

    if (recErr) throw recErr;

    const { data: sessions, error: sesErr } = await supabase
      .from("sessions")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(500);

    if (sesErr) throw sesErr;

    // Build session lookup
    const sessionMap: Record<string, any> = {};
    for (const s of sessions || []) sessionMap[s.id] = s;

    // === Compute analytics ===
    const studentStats: Record<string, { name: string; total: number; verified: number; subjects: Record<string, { total: number; verified: number }> }> = {};
    const subjectStats: Record<string, { total: number; verified: number }> = {};
    const dailyStats: Record<string, { total: number; verified: number }> = {};
    const weeklyStats: Record<string, { total: number; verified: number }> = {};
    const monthlyStats: Record<string, { total: number; verified: number }> = {};

    for (const r of records || []) {
      const session = sessionMap[r.session_id];
      const subject = session?.subject || "Unknown";
      const date = r.check_in_time?.split("T")[0] || "unknown";
      const d = new Date(r.check_in_time);
      const weekKey = `${d.getFullYear()}-W${Math.ceil(((d.getTime() - new Date(d.getFullYear(), 0, 1).getTime()) / 86400000 + 1) / 7).toString().padStart(2, "0")}`;
      const monthKey = `${d.getFullYear()}-${(d.getMonth() + 1).toString().padStart(2, "0")}`;

      // Student stats
      if (!studentStats[r.student_id]) {
        studentStats[r.student_id] = { name: r.student_name, total: 0, verified: 0, subjects: {} };
      }
      studentStats[r.student_id].total++;
      const isPresent = r.final_status === "FINAL_PRESENT" || (r.final_status === "TEMPORARY_PRESENT" && (r.trust_score || 0) >= 70);
      if (isPresent) studentStats[r.student_id].verified++;
      if (!studentStats[r.student_id].subjects[subject]) {
        studentStats[r.student_id].subjects[subject] = { total: 0, verified: 0 };
      }
      studentStats[r.student_id].subjects[subject].total++;
      if (isPresent) studentStats[r.student_id].subjects[subject].verified++;

      // Subject stats
      if (!subjectStats[subject]) subjectStats[subject] = { total: 0, verified: 0 };
      subjectStats[subject].total++;
      if (isPresent) subjectStats[subject].verified++;

      // Daily
      if (!dailyStats[date]) dailyStats[date] = { total: 0, verified: 0 };
      dailyStats[date].total++;
      if (isPresent) dailyStats[date].verified++;

      // Weekly
      if (!weeklyStats[weekKey]) weeklyStats[weekKey] = { total: 0, verified: 0 };
      weeklyStats[weekKey].total++;
      if (isPresent) weeklyStats[weekKey].verified++;

      // Monthly
      if (!monthlyStats[monthKey]) monthlyStats[monthKey] = { total: 0, verified: 0 };
      monthlyStats[monthKey].total++;
      if (isPresent) monthlyStats[monthKey].verified++;
    }

    // Format student list
    const students = Object.entries(studentStats).map(([id, s]) => ({
      id,
      name: s.name,
      total: s.total,
      verified: s.verified,
      percentage: s.total > 0 ? Math.round((s.verified / s.total) * 100) : 0,
      subjects: Object.entries(s.subjects).map(([sub, st]) => ({
        subject: sub,
        total: st.total,
        verified: st.verified,
        percentage: st.total > 0 ? Math.round((st.verified / st.total) * 100) : 0,
      })),
    }));

    const subjects = Object.entries(subjectStats).map(([name, s]) => ({
      name,
      total: s.total,
      verified: s.verified,
      percentage: s.total > 0 ? Math.round((s.verified / s.total) * 100) : 0,
    }));

    const daily = Object.entries(dailyStats)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, s]) => ({
        date,
        total: s.total,
        verified: s.verified,
        percentage: s.total > 0 ? Math.round((s.verified / s.total) * 100) : 0,
      }));

    const weekly = Object.entries(weeklyStats)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([week, s]) => ({
        week,
        total: s.total,
        verified: s.verified,
        percentage: s.total > 0 ? Math.round((s.verified / s.total) * 100) : 0,
      }));

    const monthly = Object.entries(monthlyStats)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([month, s]) => ({
        month,
        total: s.total,
        verified: s.verified,
        percentage: s.total > 0 ? Math.round((s.verified / s.total) * 100) : 0,
      }));

    const topStudents = [...students].sort((a, b) => b.percentage - a.percentage).slice(0, 10);
    const lowStudents = [...students].sort((a, b) => a.percentage - b.percentage).slice(0, 10);
    const atRiskStudents = students.filter((s) => s.percentage < 75);

    const analyticsData = {
      students,
      subjects,
      daily,
      weekly,
      monthly,
      topStudents,
      lowStudents,
      atRiskStudents,
      totalRecords: records?.length || 0,
      totalSessions: sessions?.length || 0,
    };

    // Now call AI for insights
    const LOVABLE_API_KEY = Deno.env.get("LOVABLE_API_KEY");
    let aiInsights = null;

    if (LOVABLE_API_KEY) {
      const summaryForAI = JSON.stringify({
        totalStudents: students.length,
        totalSessions: sessions?.length,
        totalRecords: records?.length,
        subjectStats: subjects,
        atRiskStudents: atRiskStudents.map((s) => ({ name: s.name, percentage: s.percentage })),
        lowAttendanceSubjects: subjects.filter((s) => s.percentage < 70),
        weeklyTrend: weekly.slice(-8),
      });

      try {
        const aiResp = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: {
            Authorization: `Bearer ${LOVABLE_API_KEY}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            model: "google/gemini-3-flash-preview",
            messages: [
              {
                role: "system",
                content:
                  "You are an educational analytics assistant. Analyze attendance data and provide actionable insights. Return a JSON object with keys: predictions (array of strings about likely future patterns), recommendations (array of strings for teachers), risks (array of objects with student name and risk description), and summary (a brief 2-3 sentence overview). Be specific and data-driven.",
              },
              {
                role: "user",
                content: `Analyze this attendance data and provide insights:\n${summaryForAI}`,
              },
            ],
            tools: [
              {
                type: "function",
                function: {
                  name: "provide_insights",
                  description: "Provide structured attendance insights",
                  parameters: {
                    type: "object",
                    properties: {
                      summary: { type: "string" },
                      predictions: { type: "array", items: { type: "string" } },
                      recommendations: { type: "array", items: { type: "string" } },
                      risks: {
                        type: "array",
                        items: {
                          type: "object",
                          properties: {
                            student: { type: "string" },
                            risk: { type: "string" },
                          },
                          required: ["student", "risk"],
                        },
                      },
                    },
                    required: ["summary", "predictions", "recommendations", "risks"],
                  },
                },
              },
            ],
            tool_choice: { type: "function", function: { name: "provide_insights" } },
          }),
        });

        if (aiResp.ok) {
          const aiData = await aiResp.json();
          const toolCall = aiData.choices?.[0]?.message?.tool_calls?.[0];
          if (toolCall) {
            aiInsights = JSON.parse(toolCall.function.arguments);
          }
        }
      } catch (e) {
        console.error("AI insights error:", e);
      }
    }

    return new Response(JSON.stringify({ ...analyticsData, aiInsights }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e) {
    console.error("Analytics error:", e);
    return new Response(JSON.stringify({ error: e instanceof Error ? e.message : "Unknown error" }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
