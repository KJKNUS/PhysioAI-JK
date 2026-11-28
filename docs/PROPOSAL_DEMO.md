# Proposal demonstration

Open `/proposal-demo` on the running PhysioAI application. This is a focused technical prototype using the existing pose and kinematics pipeline.

## Run locally

From `web/`, run `npm ci`, `npm run sync`, then `npm run dev`.
Open `http://localhost:3000/proposal-demo`. Use HTTPS on a hosted deployment.

The demo loads the existing MediaPipe Lite model and WASM assets on Start camera. It does not load the ensemble, GRU or autoencoder models. It has no new dependency or backend requirement.

## Present

1. Open the page and explain: “This technical prototype demonstrates webcam sensing, repetition counting and immediate movement feedback.”
2. Click **Start camera**, allow camera access and stand far enough back for the head, hips and raised hands to remain visible.
3. Begin with both arms at the sides. Raise both arms and lower them slowly. Demonstrate two complete repetitions.
4. Point out the skeleton overlay, left/right shoulder angles and movement guidance.
5. Use **Reset repetitions** for the next presenter. Use **Stop camera** before finishing.

The selected movement is double arm elevation. Counting and coaching use joint-angle rules, not automatic exercise classification or a clinically validated form score. The interface explicitly states this scope.

## Behaviour

- Count both arms rising and returning, using the existing adaptive repetition counter.
- Require arms down before counting the first repetition.
- Suspend counting when required landmarks are low-confidence or outside the camera image.
- Discard incomplete cycles after tracking gaps; retain completed repetitions.
- Reset repetitions without restarting the camera.
- A fresh camera start resets the session.
- Stop camera tracks on Stop, navigation away, page hide and tab hide.
- Cancel pending camera startup safely; stop any stream arriving after cancellation.
- Display permission, missing camera and model-loading errors with a retry action.
- Keep data in memory only; no video upload, recording, session persistence or fabricated results.

## Verification

Run `npx tsc --noEmit`, `npx eslint src/app/proposal-demo src/lib/pose/proposal-demo.ts`, and `node scripts/test-proposal-demo.mjs`.

Before presenting, rehearse in the actual room and browser using the real webcam. Lighting, framing and pose-model performance affect tracking.
