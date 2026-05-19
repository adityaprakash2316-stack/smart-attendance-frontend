import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  try {
    const { session_id, student_id, student_name, latitude, longitude, network_type, network_ssid, device_fingerprint } = await req.json();

    if (!session_id || !student_id || latitude == null || longitude == null) {
      return new Response(JSON.stringify({ error: "Missing fields" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const { data: session } = await supabase.from("sessions").select("*").eq("id", session_id).single();
    if (!session || !session.active) {
      return new Response(JSON.stringify({ error: "Session not active" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    // GPS validation
    const distance = haversineDistance(latitude, longitude, session.latitude, session.longitude);
    const gpsValid = distance <= session.radius_meters;

    // WiFi validation with BSSID
    let networkValid = network_type === "wifi";
    if (session.wifi_locked && session.wifi_bssid && network_ssid) {
      networkValid = network_ssid.toLowerCase() === session.wifi_bssid.toLowerCase();
    }

    // Device validation
    let deviceValid = true;
    if (device_fingerprint) {
      const { data: student } = await supabase.from("students").select("device_fingerprint").eq("student_code", student_id).single();
      if (student?.device_fingerprint && student.device_fingerprint !== device_fingerprint) {
        deviceValid = false;
      }
    }

    const status = (!gpsValid || !deviceValid) ? "SUSPICIOUS" : "ACTIVE";

    await supabase.from("heartbeats").insert({
      session_id, student_id, student_name, latitude, longitude,
      network_type, network_ssid, device_fingerprint,
      gps_valid: gpsValid, network_valid: networkValid, device_valid: deviceValid,
      status,
    });

    await supabase
      .from("attendance_records")
      .update({
        heartbeat_status: status,
        last_heartbeat_at: new Date().toISOString(),
      })
      .eq("session_id", session_id)
      .eq("student_id", student_id);

    return new Response(JSON.stringify({ success: true, status, gps_valid: gpsValid, distance: Math.round(distance) }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
