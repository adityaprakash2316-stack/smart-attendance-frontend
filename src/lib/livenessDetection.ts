import * as faceapi from "@vladmandic/face-api";

export type LivenessChallenge = "blink" | "turn_left" | "turn_right" | "nod";

export interface LivenessResult {
  passed: boolean;
  reason?: string;
}

// Eye aspect ratio — detects blink when EAR drops below threshold
function getEAR(eye: faceapi.Point[]): number {
  const A = Math.hypot(eye[1].x - eye[5].x, eye[1].y - eye[5].y);
  const B = Math.hypot(eye[2].x - eye[4].x, eye[2].y - eye[4].y);
  const C = Math.hypot(eye[0].x - eye[3].x, eye[0].y - eye[3].y);
  return (A + B) / (2.0 * C);
}

export function getRandomChallenge(): LivenessChallenge {
  const challenges: LivenessChallenge[] = ["blink", "turn_left", "turn_right", "nod"];
  return challenges[Math.floor(Math.random() * challenges.length)];
}

export function challengeLabel(challenge: LivenessChallenge): string {
  switch (challenge) {
    case "blink":      return "Please blink twice";
    case "turn_left":  return "Turn your head to the LEFT";
    case "turn_right": return "Turn your head to the RIGHT";
    case "nod":        return "Please nod your head (up & down)";
  }
}

export async function runLivenessCheck(
  video: HTMLVideoElement,
  challenge: LivenessChallenge,
  onProgress?: (msg: string) => void
): Promise<LivenessResult> {
  const SAMPLE_MS  = 100;
  const TIMEOUT_MS = 20000; // ← was 8000 — 20s gives plenty of time

  // ── Blink: raised from 0.21 → 0.25 (more lenient for low-res webcams) ──
  const EAR_BLINK = 0.25;

  // ── Head turn: unchanged ──
  const YAW_THRESH = 0.25;

  // ── Nod: absolute Y pixel delta instead of broken ratio ──
  const NOD_PIXEL_THRESH = 8; // pixels of nose movement up/down

  return new Promise((resolve) => {
    let blinkCount   = 0;
    let eyeWasOpen   = true;
    let turnDetected = false;
    let nodUp        = false;
    let nodDown      = false;
    let elapsed      = 0;

    // For nod: track nose Y baseline
    let noseTipYBaseline: number | null = null;
    let nodDownTriggered = false;

    const interval = setInterval(async () => {
      elapsed += SAMPLE_MS;

      const remaining = Math.ceil((TIMEOUT_MS - elapsed) / 1000);
      if (elapsed >= TIMEOUT_MS) {
        clearInterval(interval);
        resolve({ passed: false, reason: "Time limit exceeded. Please try again." });
        return;
      }

      try {
        const detection = await faceapi
          .detectSingleFace(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.1 }))
          .withFaceLandmarks();

        if (!detection) {
          onProgress?.(`No face detected — centre your face (${remaining}s)`);
          return;
        }

        const lm       = detection.landmarks;
        const leftEye  = lm.getLeftEye();
        const rightEye = lm.getRightEye();
        const nose     = lm.getNose();
        const jaw      = lm.getJawOutline();

        // ── BLINK ────────────────────────────────────────────────────────
        if (challenge === "blink") {
          const ear = (getEAR(leftEye) + getEAR(rightEye)) / 2;
          if (ear < EAR_BLINK && eyeWasOpen) {
            blinkCount++;
            eyeWasOpen = false;
            onProgress?.(`Blink ${blinkCount}/2 detected ✓`);
          } else if (ear >= EAR_BLINK) {
            eyeWasOpen = true;
          }
          if (blinkCount < 2) {
            onProgress?.(`Blink ${blinkCount}/2 — keep blinking (${remaining}s)`);
          }
          if (blinkCount >= 2) {
            clearInterval(interval);
            resolve({ passed: true });
          }
        }

        // ── HEAD TURN ────────────────────────────────────────────────────
        if (challenge === "turn_left" || challenge === "turn_right") {
          const jawCentreX = (jaw[0].x + jaw[jaw.length - 1].x) / 2;
          const noseTipX   = nose[3].x;
          const faceWidth  = jaw[jaw.length - 1].x - jaw[0].x;
          const normYaw    = (noseTipX - jawCentreX) / (faceWidth || 1);

          if (challenge === "turn_left"  && normYaw < -YAW_THRESH) turnDetected = true;
          if (challenge === "turn_right" && normYaw >  YAW_THRESH) turnDetected = true;

          onProgress?.(
            turnDetected
              ? "Head turn detected ✓"
              : `Keep turning… (${remaining}s)`
          );
          if (turnDetected) { clearInterval(interval); resolve({ passed: true }); }
        }

        // ── NOD — fixed: use absolute pixel delta, not broken ratio ─────
        if (challenge === "nod") {
          const noseTipY = nose[3].y;

          // Establish baseline on first detected frame
          if (noseTipYBaseline === null) {
            noseTipYBaseline = noseTipY;
          }

          const delta = noseTipY - noseTipYBaseline;

          // Nod down = nose moves DOWN (Y increases in image coords)
          if (!nodDownTriggered && delta > NOD_PIXEL_THRESH) {
            nodDownTriggered = true;
            onProgress?.("Nod down detected — now come back up ✓");
          }

          // Nod up = nose returns UP (Y back near baseline or above)
          if (nodDownTriggered && delta < NOD_PIXEL_THRESH / 2) {
            nodUp = true;
          }

          if (!nodDownTriggered) {
            onProgress?.(`Nod your head down… (${remaining}s)`);
          } else if (!nodUp) {
            onProgress?.(`Now back up… (${remaining}s)`);
          }

          if (nodUp) {
            clearInterval(interval);
            resolve({ passed: true });
          }
        }

      } catch { /* frame error — skip this sample */ }
    }, SAMPLE_MS);
  });
}
