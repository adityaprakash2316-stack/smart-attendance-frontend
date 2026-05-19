import * as faceapi from "face-api.js";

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
  const SAMPLE_MS    = 100;
  const TIMEOUT_MS   = 8000;
  const EAR_BLINK    = 0.21;
  const YAW_THRESH   = 0.25; // head turn threshold (normalised)
  const PITCH_THRESH = 0.15; // nod threshold

  return new Promise((resolve) => {
    let blinkCount        = 0;
    let eyeWasOpen        = true;
    let turnDetected      = false;
    let nodUp             = false;
    let nodDown           = false;
    let elapsed           = 0;

    const interval = setInterval(async () => {
      elapsed += SAMPLE_MS;
      if (elapsed >= TIMEOUT_MS) {
        clearInterval(interval);
        resolve({ passed: false, reason: "Time limit exceeded. Please try again." });
        return;
      }

      try {
        const detection = await faceapi
          .detectSingleFace(video, new faceapi.TinyFaceDetectorOptions())
          .withFaceLandmarks();

        if (!detection) { onProgress?.("No face detected — centre your face"); return; }

        const lm        = detection.landmarks;
        const leftEye   = lm.getLeftEye();
        const rightEye  = lm.getRightEye();
        const nose      = lm.getNose();
        const jaw       = lm.getJawOutline();

        if (challenge === "blink") {
          const ear = (getEAR(leftEye) + getEAR(rightEye)) / 2;
          if (ear < EAR_BLINK && eyeWasOpen) {
            blinkCount++;
            eyeWasOpen = false;
            onProgress?.(`Blink ${blinkCount}/2 detected ✓`);
          } else if (ear >= EAR_BLINK) {
            eyeWasOpen = true;
          }
          if (blinkCount >= 2) {
            clearInterval(interval);
            resolve({ passed: true });
          }
        }

        if (challenge === "turn_left" || challenge === "turn_right") {
          // Estimate yaw from nose tip vs jaw centre
          const jawCentreX  = (jaw[0].x + jaw[jaw.length - 1].x) / 2;
          const noseTipX    = nose[3].x;
          const faceWidth   = jaw[jaw.length - 1].x - jaw[0].x;
          const normYaw     = (noseTipX - jawCentreX) / (faceWidth || 1);

          if (challenge === "turn_left"  && normYaw < -YAW_THRESH) turnDetected = true;
          if (challenge === "turn_right" && normYaw >  YAW_THRESH) turnDetected = true;

          onProgress?.(turnDetected ? "Head turn detected ✓" : "Keep turning…");
          if (turnDetected) { clearInterval(interval); resolve({ passed: true }); }
        }

        if (challenge === "nod") {
          const noseTipY  = nose[3].y;
          const jawTopY   = jaw[0].y;
          const faceH     = Math.abs(noseTipY - jawTopY);
          const normPitch = (noseTipY - jawTopY) / (faceH || 1);

          if (normPitch > 1 + PITCH_THRESH) nodDown = true;
          if (nodDown && normPitch < 1 - PITCH_THRESH) nodUp = true;

          onProgress?.(nodUp ? "Nod detected ✓" : "Keep nodding…");
          if (nodUp) { clearInterval(interval); resolve({ passed: true }); }
        }
      } catch { /* frame error, skip */ }
    }, SAMPLE_MS);
  });
}