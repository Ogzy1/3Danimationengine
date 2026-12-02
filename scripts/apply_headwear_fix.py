from pathlib import Path

p = Path(r"C:\Users\DELL\Downloads\youtubeautomation\blunderlab_youtube_1\src\engine\characters\GeometricRig3D.ts")
txt = p.read_text(encoding="utf-8")

method = """
  public setHeadwear(headwearType: string) {
    while (this.hatGroup.children.length > 0) {
      this.hatGroup.remove(this.hatGroup.children[0]);
    }
    if (headwearType === "beanie") {
      this.build3DBeanie();
    } else if (headwearType === "flat_cap") {
      this.build3DFlatCap();
    } else if (headwearType === "top_hat") {
      this.build3DTopHat();
    } else if (headwearType === "hard_hat") {
      this.build3DHardHat();
    } else if (headwearType === "miner_slouch") {
      this.build3DMinerHat();
    } else if (headwearType === "fedora") {
      this.build3DFedora();
    } else if (headwearType === "pilot_cap") {
      this.build3DPilotCap();
    }
  }
"""

target = "  public equipProp("
if target in txt:
    txt = txt.replace(target, method + "\n" + target, 1)
    p.write_text(txt, encoding="utf-8")
    print("SUCCESS: setHeadwear inserted! Verified:", "setHeadwear" in p.read_text(encoding="utf-8"))
else:
    print("ERROR: target not found")
