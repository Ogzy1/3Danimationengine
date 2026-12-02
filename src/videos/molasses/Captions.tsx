import React from "react";
import { useCurrentFrame, useVideoConfig } from "remotion";

export interface WordCue {
  word: string;
  s: number; // start time in seconds
  e: number; // end time in seconds
}

interface CaptionsProps {
  words: WordCue[];
}

export const Captions: React.FC<CaptionsProps> = ({ words }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const currentTime = frame / fps;

  if (!words || words.length === 0) return null;

  // Find the index of the currently spoken word
  const activeIndex = words.findIndex(
    (w) => currentTime >= w.s && currentTime <= w.e
  );

  // If no word is currently active, find the closest upcoming word or recent word within 0.4s
  let displayIndex = activeIndex;
  if (displayIndex === -1) {
    displayIndex = words.findIndex((w) => w.s > currentTime);
    if (displayIndex > 0 && currentTime - words[displayIndex - 1].e < 0.4) {
      displayIndex = displayIndex - 1;
    } else if (displayIndex === -1 && words.length > 0 && currentTime - words[words.length - 1].e < 0.8) {
      displayIndex = words.length - 1;
    } else {
      return null;
    }
  }

  // Group words into short 3 to 5-word phrases around the active word
  const chunkSize = 4;
  const chunkStart = Math.floor(displayIndex / chunkSize) * chunkSize;
  const visibleWords = words.slice(chunkStart, chunkStart + chunkSize);

  return (
    <div
      style={{
        position: "absolute",
        bottom: 260,
        left: 0,
        right: 0,
        display: "flex",
        justifyContent: "center",
        alignItems: "center",
        flexWrap: "wrap",
        gap: "14px",
        padding: "0 60px",
        zIndex: 100,
        pointerEvents: "none",
        fontFamily: "'Montserrat', 'Impact', 'Arial Black', sans-serif",
      }}
    >
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          justifyContent: "center",
          gap: "14px",
          background: "rgba(0, 0, 0, 0.45)",
          padding: "16px 28px",
          borderRadius: "24px",
          backdropFilter: "blur(6px)",
          boxShadow: "0 10px 30px rgba(0, 0, 0, 0.5)",
        }}
      >
        {visibleWords.map((item, idx) => {
          const globalIdx = chunkStart + idx;
          const isActive = globalIdx === activeIndex;

          return (
            <span
              key={globalIdx}
              style={{
                fontSize: 54,
                fontWeight: 900,
                textTransform: "uppercase",
                letterSpacing: "1px",
                margin: "4px 12px",
                color: isActive ? "#FFE600" : "#FFFFFF", // Neon Yellow highlight on active word!
                transform: isActive ? "scale(1.18)" : "scale(1.0)",
                transition: "transform 0.08s ease, color 0.08s ease",
                WebkitTextStroke: isActive ? "3px #000000" : "2.5px #000000",
                textShadow: isActive
                  ? "0 0 20px rgba(255, 230, 0, 0.8), 0 4px 8px #000"
                  : "0 4px 8px rgba(0, 0, 0, 0.8)",
                display: "inline-block",
              }}
            >
              {item.word}
            </span>
          );
        })}
      </div>
    </div>
  );
};

