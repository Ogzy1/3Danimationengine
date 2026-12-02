import cv2
import os
import json
from pathlib import Path

video_path = "references/analysis_i4hYq1oSXTg/ref_cart.webm"
cap = cv2.VideoCapture(video_path)
fps = cap.get(cv2.CAP_PROP_FPS)
total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT))
duration = total_frames / fps
print(f"FPS: {fps}, Total Frames: {total_frames}, Duration: {duration:.2f}s")

cuts = []
prev_hist = None
frame_idx = 0
while cap.isOpened():
    ret, frame = cap.read()
    if not ret:
        break
    hsv = cv2.cvtColor(frame, cv2.COLOR_BGR2HSV)
    hist = cv2.calcHist([hsv], [0, 1], None, [16, 16], [0, 180, 0, 256])
    cv2.normalize(hist, hist, alpha=0, beta=1, norm_type=cv2.NORM_MINMAX)
    if prev_hist is not None:
        diff = cv2.compareHist(prev_hist, hist, cv2.HISTCMP_BHATTACHARYYA)
        if diff > 0.45:
            cuts.append({
                "frame": frame_idx,
                "time": round(frame_idx / fps, 2),
                "diff": round(float(diff), 3)
            })
    prev_hist = hist
    frame_idx += 1
cap.release()

print(f"Detected {len(cuts)} scene cuts:")
for c in cuts:
    print(f"  Cut at {c['time']}s (frame {c['frame']}, diff {c['diff']})")

with open("references/analysis_i4hYq1oSXTg/cuts.json", "w") as f:
    json.dump({"fps": fps, "total_frames": total_frames, "duration": duration, "cuts": cuts}, f, indent=2)
