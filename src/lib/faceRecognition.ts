import * as faceapi from "@vladmandic/face-api";

let modelsLoaded = false;

export async function loadFaceModels(): Promise<void> {
  if (modelsLoaded) return;

  const MODEL_URL = "/model";

  await Promise.all([
    faceapi.nets.ssdMobilenetv1.loadFromUri(MODEL_URL),
    faceapi.nets.faceLandmark68Net.loadFromUri(MODEL_URL),
    faceapi.nets.faceRecognitionNet.loadFromUri(MODEL_URL),
  ]);

  modelsLoaded = true;
  console.log("[FaceRecognition] Models loaded successfully");
}

// ── Extract face descriptor from a video element ──────────────────────────────
export async function getFaceDescriptor(
  video: HTMLVideoElement
): Promise<Float32Array | null> {
  await loadFaceModels();

  const detection = await faceapi
    .detectSingleFace(video, new faceapi.SsdMobilenetv1Options({ minConfidence: 0.3 }))
    .withFaceLandmarks()
    .withFaceDescriptor();

  if (!detection) return null;
  return detection.descriptor;
}

// ── Compare two face descriptors ───────────────────────────────────────────────
// Returns true if faces match (distance < threshold)
export function compareFaces(
  descriptor1: Float32Array,
  descriptor2: Float32Array,
  threshold = 0.5
): boolean {
  const distance = faceapi.euclideanDistance(descriptor1, descriptor2);
  console.debug("[FaceRecognition] Distance:", distance, "Threshold:", threshold);
  return distance < threshold;
}

// ── Convert Float32Array ↔ JSON string (for storage) ─────────────────────────
export function descriptorToJson(descriptor: Float32Array): string {
  return JSON.stringify(Array.from(descriptor));
}

export function jsonToDescriptor(json: string): Float32Array {
  return new Float32Array(JSON.parse(json));
}

// ── Compare stored JSON string with live descriptor ────────────────────────────
export function compareFaceWithStored(
  storedJson: string,
  liveDescriptor: Float32Array,
  threshold = 0.5
): boolean {
  try {
    const stored = jsonToDescriptor(storedJson);
    return compareFaces(stored, liveDescriptor, threshold);
  } catch {
    return false;
  }
}





