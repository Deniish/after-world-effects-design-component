"use client";

/**
 * SceneManager.jsx
 * ─────────────────────────────────────────────────────────────────────────────
 * Orchestrates the two-scene flow:
 *
 *   [ASCIIImage]  ──scroll to threshold──►  [AnotherWorld]
 *                 ◄──"exit dimension"────
 *
 * Usage:
 *   import SceneManager from "./SceneManager";
 *
 *   <SceneManager
 *     imageSrc="/your-image.png"
 *     planeBaseHeight={20}
 *     enableWaves={true}
 *     bgThreshold={1.0}
 *   />
 *
 * The component is fully self-contained: mount it once at the top of your page.
 * ─────────────────────────────────────────────────────────────────────────────
 */

import { useRef, useState, useCallback } from "react";
import ASCIIImage from "./ASCIIImage";
import AnotherWorld from "./AnotherWorld";

// Scene state machine
//   ascii    → user sees the ASCII portrait, can scroll to enter
//   entering → black overlay is up, AnotherWorld is pre-mounted but hidden
//   world    → AnotherWorld is fully visible
//   exiting  → AnotherWorld is fading out, ASCIIImage will reappear
const SCENES = { ASCII: "ascii", ENTERING: "entering", WORLD: "world", EXITING: "exiting" };

export default function SceneManager({
  imageSrc,
  planeBaseHeight = 20,
  enableWaves = true,
  bgThreshold = 1.0,
  mouthUV,
}) {
  const [scene, setScene] = useState(SCENES.ASCII);
  const asciiRef = useRef(null); // exposes resetScroll()

  // ── Called by ASCIIImage when scroll crosses threshold ─────────────────────
  const handleEnter = useCallback(() => {
    setScene(SCENES.ENTERING);
    // Short delay: ASCIIImage's black overlay is already showing.
    // AnotherWorld mounts just below it, both look like solid black → seamless.
    setTimeout(() => setScene(SCENES.WORLD), 120);
  }, []);

  // ── Called by AnotherWorld's "exit dimension" button ───────────────────────
  const handleExit = useCallback(() => {
    setScene(SCENES.EXITING);

    // 1) Reset ASCIIImage scroll so the portrait snaps back to start
    asciiRef.current?.resetScroll();

    // 2) Give AnotherWorld time to fade out before unmounting it
    setTimeout(() => setScene(SCENES.ASCII), 700);
  }, []);

  const showAscii      = scene === SCENES.ASCII || scene === SCENES.EXITING;
  const showOtherWorld = scene === SCENES.ENTERING || scene === SCENES.WORLD;
  const worldVisible   = scene === SCENES.WORLD;

  return (
    <>
      {/* ── ASCIIImage ── always mounted so the instance survives; hidden while in the other world */}
      <div
        style={{
          position: "fixed",
          inset: 0,
          zIndex: 1,
          // Fade out only during the exit transition (scroll back animation not needed —
          // ASCIIImage's own black overlay already covers itself on enter)
          opacity: scene === SCENES.EXITING ? 0 : 1,
          transition: scene === SCENES.EXITING ? "opacity 0.6s ease" : "none",
          // Let pointer events pass through when invisible
          pointerEvents: showAscii ? "auto" : "none",
        }}
      >
        <ASCIIImage
          ref={asciiRef}
          imageSrc={imageSrc}
          planeBaseHeight={planeBaseHeight}
          enableWaves={enableWaves}
          bgThreshold={bgThreshold}
          mouthUV={mouthUV}
          onEnter={handleEnter}
        />
      </div>

      {/* ── AnotherWorld ── mounted just before transition, unmounted after exit */}
      {showOtherWorld && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 2,
            // Fade in once scene === WORLD; fade out handled inside AnotherWorld's own CSS
            opacity: worldVisible ? 1 : 0,
            transition: "opacity 0.6s ease",
            pointerEvents: worldVisible ? "auto" : "none",
          }}
        >
          <AnotherWorld onExit={handleExit} />
        </div>
      )}
    </>
  );
}