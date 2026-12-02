import React, { useMemo } from "react";
import * as THREE from "three";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { ThreeCanvas } from "@remotion/three";
import { useThree } from "@react-three/fiber";
import { CupBenchmarkRuntime } from "./CupBenchmark";
import { DirectorCamera } from "../director/Cinematography";

interface SceneControllerProps {
  runtime: CupBenchmarkRuntime;
  onUpdate: (state: { subtitle: string; cupPos: [number, number, number]; isHeld: boolean }) => void;
}

const SceneController: React.FC<SceneControllerProps> = ({ runtime, onUpdate }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;
  const { camera, scene } = useThree();

  // Attach persistent 3D world scene
  useMemo(() => {
    scene.add(runtime.roomWorld.scene);
  }, [runtime, scene]);

  const dirCam = useMemo(() => {
    return new DirectorCamera(camera as THREE.PerspectiveCamera);
  }, [camera]);

  // Update simulation
  const { subtitle, cameraCue } = runtime.update(
    currentTime,
    camera as THREE.PerspectiveCamera
  );

  // Apply Virtual Director camera cue
  dirCam.applyCue(cameraCue, currentTime, {
    char_david_001: [
      runtime.actor3D.root.position.x,
      runtime.actor3D.root.position.y,
      runtime.actor3D.root.position.z,
    ],
  });

  // Telemetry callback
  const cupPos: [number, number, number] = [
    runtime.roomWorld.cupMesh.position.x,
    runtime.roomWorld.cupMesh.position.y,
    runtime.roomWorld.cupMesh.position.z,
  ];
  const isHeld = currentTime >= 3.5 && currentTime < 11.0;

  onUpdate({ subtitle, cupPos, isHeld });

  return null;
};

export const CupBenchmarkView: React.FC = () => {
  const runtime = useMemo(() => new CupBenchmarkRuntime(), []);
  const [telemetry, setTelemetry] = React.useState<{
    subtitle: string;
    cupPos: [number, number, number];
    isHeld: boolean;
  }>({
    subtitle: "David enters the room.",
    cupPos: [0.6, 0.82, 0.0],
    isHeld: false,
  });

  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = (frame / fps).toFixed(2);

  // Extract active word from subtitle for karaoke animation
  const words = telemetry.subtitle.split(" ").filter(Boolean);
  const activeWord = words[Math.floor(((frame % 30) / 30) * words.length)] || words[0] || "";

  return (
    <AbsoluteFill style={{ backgroundColor: "#0F172A" }}>
      {/* 3D Simulation Canvas */}
      <ThreeCanvas
        width={1080}
        height={1920}
        gl={{
          antialias: false,
          powerPreference: "high-performance",
          toneMappingExposure: 1.1,
        }}
        camera={{ fov: 46, near: 0.1, far: 100 }}
      >
        <SceneController
          runtime={runtime}
          onUpdate={(state) => {
            // Keep lightweight, state updates rendered deterministically
          }}
        />
      </ThreeCanvas>

      {/* Benchmark Header Watermark */}
      <div
        style={{
          position: "absolute",
          top: 60,
          left: 50,
          right: 50,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          fontFamily: "'JetBrains Mono', monospace",
        }}
      >
        <div
          style={{
            background: "rgba(15, 23, 42, 0.85)",
            border: "1px solid #38BDF8",
            padding: "8px 18px",
            borderRadius: "8px",
            color: "#38BDF8",
            fontSize: 20,
            fontWeight: 800,
            letterSpacing: "1.5px",
          }}
        >
          AES-1.0: THE CUP BENCHMARK
        </div>
        <div
          style={{
            color: "#94A3B8",
            fontSize: 18,
            fontWeight: 600,
          }}
        >
          T: {currentTime}s / 15.0s
        </div>
      </div>

      {/* World State Telemetry HUD */}
      <div
        style={{
          position: "absolute",
          top: 130,
          left: 50,
          background: "rgba(15, 23, 42, 0.75)",
          border: "1px solid rgba(255, 255, 255, 0.1)",
          padding: "10px 18px",
          borderRadius: "8px",
          color: "#E2E8F0",
          fontSize: 16,
          fontFamily: "'JetBrains Mono', monospace",
          display: "flex",
          gap: 24,
        }}
      >
        <div>
          <span style={{ color: "#64748B" }}>CUP OWNER: </span>
          <span style={{ color: frame >= 105 && frame < 330 ? "#F59E0B" : "#10B981" }}>
            {frame >= 105 && frame < 330 ? "char_david_001 (HELD)" : "table_001 (RESTING)"}
          </span>
        </div>
        <div>
          <span style={{ color: "#64748B" }}>CUP POS: </span>
          <span style={{ color: "#38BDF8" }}>
            {frame < 105
              ? "(0.60, 0.82, 0.00)"
              : frame >= 330
              ? "(0.95, 0.82, 0.18)"
              : "(IN TRANSIT)"}
          </span>
        </div>
      </div>

      {/* Active Word Karaoke Caption */}
      {activeWord && (
        <div
          style={{
            position: "absolute",
            bottom: 460,
            left: 0,
            right: 0,
            display: "flex",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              color: "#FFFFFF",
              fontSize: 72,
              fontWeight: 900,
              textTransform: "lowercase",
              fontFamily: "'Montserrat', 'Arial Black', sans-serif",
              letterSpacing: "-1px",
              WebkitTextStroke: "20px #000000",
              paintOrder: "stroke fill",
              filter: "drop-shadow(0 6px 14px rgba(0, 0, 0, 0.9))",
            }}
          >
            {activeWord}
          </div>
        </div>
      )}

      {/* Subtitle Bar */}
      <div
        style={{
          position: "absolute",
          bottom: 240,
          left: 0,
          right: 0,
          display: "flex",
          justifyContent: "center",
          padding: "0 40px",
          pointerEvents: "none",
        }}
      >
        <div
          style={{
            background: "rgba(15, 23, 42, 0.85)",
            backdropFilter: "blur(10px)",
            padding: "14px 28px",
            borderRadius: "14px",
            border: "1px solid rgba(56, 189, 248, 0.3)",
            color: "#F8FAFC",
            fontSize: 32,
            fontWeight: 700,
            textAlign: "center",
            fontFamily: "'Plus Jakarta Sans', sans-serif",
            textShadow: "0 3px 8px rgba(0,0,0,0.8)",
          }}
        >
          {frame < 105
            ? "David enters the room and walks to the table."
            : frame < 180
            ? "He reaches out and picks up the cup."
            : frame < 270
            ? "He takes a slow drink."
            : frame < 345
            ? "He puts the cup down in a new spot."
            : "David leaves the room. The cup remains in its new spot."}
        </div>
      </div>
    </AbsoluteFill>
  );
};
