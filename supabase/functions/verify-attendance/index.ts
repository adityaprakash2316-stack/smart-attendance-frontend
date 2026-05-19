import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers":
    "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

function haversineDistance(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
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
    const {
      session_id, student_id, student_name, latitude, longitude,
      bluetooth_device_id, bluetooth_rssi, bluetooth_detected,
      network_type, network_ssid, mesh_peer_count, mesh_peer_ids,
      device_fingerprint, mock_location_detected,
      suspicious_reasons: clientSuspiciousReasons,
      trust_score, wifi_bssid_match, subject,
      gps_score, wifi_score, device_score, mesh_score, heartbeat_score,
    } = await req.json();

    if (!session_id || !student_id || !student_name || latitude == null || longitude == null) {
      return new Response(
        JSON.stringify({ error: "Missing required fields" }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      );
    }

    const supabase = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);

    const clientIp = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
                     req.headers.get("cf-connecting-ip") || "unknown";

    const { data: session, error: sessionError } = await supabase
      .from("sessions").select("*").eq("id", session_id).single();

    if (sessionError || !session) {
      return new Response(JSON.stringify({ error: "Session not found" }), { status: 404, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }
    if (!session.active) {
      return new Response(JSON.stringify({ error: "Session is not active" }), { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    const suspiciousReasons: string[] = [...(clientSuspiciousReasons || [])];

    // GPS
    const distance = haversineDistance(latitude, longitude, session.latitude, session.longitude);
    const gpsVerified = distance <= session.radius_meters;
    if (!gpsVerified) suspiciousReasons.push(`GPS ${Math.round(distance)}m exceeds ${session.radius_meters}m radius`);

    // Bluetooth
    let bluetoothVerified = false;
    const RSSI_THRESHOLD = -75;
    if (bluetooth_detected && bluetooth_device_id && bluetooth_rssi != null && bluetooth_rssi >= RSSI_THRESHOLD) {
      bluetoothVerified = true;
    }

    // Network
    let networkVerified = false;
    let ipApproved = false;
    if (clientIp && session.approved_ip_prefix) ipApproved = clientIp.startsWith(session.approved_ip_prefix);
    const isWifi = network_type === "wifi";

    // WiFi BSSID matching
    if (session.wifi_locked && session.wifi_bssid) {
      networkVerified = wifi_bssid_match === true;
    } else {
      const ssidMatch = !network_ssid || !session.approved_network || network_ssid === session.approved_network;
      networkVerified = isWifi && (ipApproved || ssidMatch);
    }

    // Mesh
    const meshPeerCountVal = mesh_peer_count || 0;
    const { count: serverPeerCount } = await supabase
      .from("mesh_peer_verifications")
      .select("*", { count: "exact", head: true })
      .eq("session_id", session_id)
      .eq("verified_student_id", student_id);

    const totalMeshConnections = Math.max(serverPeerCount || 0, meshPeerCountVal);
    const meshVerified = totalMeshConnections >= 1;

    // Device
    let deviceVerified = true;
    if (device_fingerprint) {
      const { data: student } = await supabase.from("students").select("device_fingerprint").eq("student_code", student_id).single();
      if (student?.device_fingerprint && student.device_fingerprint !== device_fingerprint) {
        deviceVerified = false;
        suspiciousReasons.push("Device fingerprint mismatch");
      }
    }

    if (mock_location_detected) suspiciousReasons.push("Mock location indicators detected");

    const allVerified = gpsVerified && networkVerified && deviceVerified;
    const suspicious = suspiciousReasons.length > 0 || mock_location_detected === true;
    const status = gpsVerified ? "present" : "absent";

    // Determine final status based on trust score
    const finalStatus = (trust_score || 0) >= 70 ? "TEMPORARY_PRESENT" : "INVALID";

    const { data: record, error: insertError } = await supabase
      .from("attendance_records")
      .insert({
        session_id, student_id, student_name, latitude, longitude,
        distance_meters: Math.round(distance), status,
        verified: allVerified,
        bluetooth_verified: bluetoothVerified,
        bluetooth_rssi: bluetooth_rssi || null,
        bluetooth_device_id: bluetooth_device_id || null,
        network_verified: networkVerified,
        network_type: network_type || null,
        client_ip: clientIp,
        network_ssid: network_ssid || null,
        mesh_verified: meshVerified,
        mesh_peer_count: totalMeshConnections,
        trust_score: trust_score || 0,
        final_status: finalStatus,
        wifi_bssid_match: wifi_bssid_match || false,
        subject: subject || session.subject || "",
        gps_score: gps_score || 0,
        wifi_score: wifi_score || 0,
        device_score: device_score || 0,
        mesh_score: mesh_score || 0,
        heartbeat_score: heartbeat_score || 0,
      })
      .select()
      .single();

    if (insertError) {
      return new Response(JSON.stringify({ error: insertError.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
    }

    await supabase.from("network_verification_logs").insert({
      attendance_id: record.id, student_id, session_id,
      client_ip: clientIp, network_type: network_type || null,
      network_ssid: network_ssid || null, ip_approved: ipApproved,
      network_approved: networkVerified, verified: allVerified,
    });

    return new Response(
      JSON.stringify({
        success: true, verified: allVerified, suspicious,
        suspicious_reasons: suspiciousReasons,
        trust_score: trust_score || 0,
        final_status: finalStatus,
        checks: {
          gps: { passed: gpsVerified, distance_meters: Math.round(distance) },
          bluetooth: { passed: bluetoothVerified },
          network: { passed: networkVerified, wifi_bssid_match: wifi_bssid_match || false },
          mesh: { passed: meshVerified, peer_count: totalMeshConnections },
          device: { passed: deviceVerified },
          spoof: { passed: !mock_location_detected },
        },
        record,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    );
  } catch (err: any) {
    return new Response(JSON.stringify({ error: err.message }), { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } });
  }
});
