import React, { useMemo, useEffect } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { EffectComposer } from "@react-three/postprocessing";
import { BlendFunction, BloomEffect, ToneMappingEffect, ToneMappingMode } from "postprocessing";
import { InkPass } from "../../videos/bridge/ink";
import { LensBlur } from "../../videos/bridge/lensblur";
import { GradeEffect, GradeParams } from "../../videos/bridge/grade";

const EXPLAINER_DAY_GRADE: GradeParams = {
  // Calibrated to Download.mp4 reference: crisp contrast (152-168) + balanced saturation (42-47, never oversaturated)
  ky: [0.014, 0.118, 0.30, 0.57, 0.81, 0.92, 0.985],
  sat: [1.05, 1.12, 1.07],
  tintS: [0.008, -0.002],
  tintM: [0.0, 0.002],
  tintH: [-0.006, 0.005],
  vig: [0.04, 0.58],
};

const EXPLAINER_GOLDEN_GRADE: GradeParams = {
  ky: [0.014, 0.115, 0.295, 0.565, 0.805, 0.92, 0.985],
  sat: [1.06, 1.13, 1.10],
  tintS: [0.012, 0.002],
  tintM: [0.003, 0.005],
  tintH: [-0.012, 0.006],
  vig: [0.06, 0.56],
};

export interface FilmPostComposerProps {
  enableInk?: boolean;
  enableDof?: boolean;
  enableBloom?: boolean;
  enableGrade?: boolean;
  focusDistance?: number;
  focusDistanceRef?: React.MutableRefObject<number>;
  dofStrength?: number;
  gradeTheme?: "day" | "golden";
  gradeAmount?: number;
}

export const FilmPostComposer: React.FC<FilmPostComposerProps> = React.memo(({
  enableInk = true,
  enableDof = true,
  enableBloom = true,
  enableGrade = true,
  focusDistance = 4.2,
  focusDistanceRef,
  dofStrength = 1.8,
  gradeTheme = "day",
  gradeAmount = 0.42,
}) => {
  const { camera, scene } = useThree();

  const fx = useMemo(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const ink = new InkPass(scene, cam, {
      widthNear: 3.8,
      widthFar: 2.2,
      distNear: 4,
      distFar: 55,
      farOpacity: 0.9,
    });
    const lens = new LensBlur({ maxCoC: 10, nearScale: 0.9 });
    // Strict emissive-only bloom threshold (>1.05) prevents bright white cartoon heads from blooming
    const bloom = new BloomEffect({
      blendFunction: BlendFunction.ADD,
      intensity: 0.25,
      luminanceThreshold: 1.05,
      luminanceSmoothing: 0.15,
      mipmapBlur: true,
      levels: 4,
      radius: 0.4,
    });
    const tone = new ToneMappingEffect({ mode: ToneMappingMode.ACES_FILMIC });
    const grade = new GradeEffect(
      gradeTheme === "golden" ? EXPLAINER_GOLDEN_GRADE : EXPLAINER_DAY_GRADE,
      gradeAmount ?? 0.88
    );

    return { ink, lens, bloom, tone, grade };
  }, [camera, scene, gradeTheme, gradeAmount]);

  useEffect(() => {
    return () => {
      try {
        if (fx.ink && typeof (fx.ink as any).dispose === "function") {
          (fx.ink as any).dispose();
        }
      } catch {
        // safe disposal
      }
    };
  }, [fx]);

  const resolvedFocus = focusDistanceRef ? focusDistanceRef.current : focusDistance;
  fx.lens.focus = Math.max(0.5, resolvedFocus);
  fx.lens.cInf = enableDof ? dofStrength : 0;

  return (
    <EffectComposer multisampling={0}>
      {enableInk ? <primitive object={fx.ink} dispose={null} /> : null}
      {enableDof ? <primitive object={fx.lens.pre} dispose={null} /> : null}
      {enableDof ? <primitive object={fx.lens.main} dispose={null} /> : null}
      {enableBloom ? <primitive object={fx.bloom} dispose={null} /> : null}
      <primitive object={fx.tone} dispose={null} />
      {enableGrade ? <primitive object={fx.grade} dispose={null} /> : null}
    </EffectComposer>
  );
});
