from pathlib import Path

p = Path("blunderlab_youtube_1/src/engine/characters/GeometricRig3D.ts")
content = p.read_text(encoding="utf-8")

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
if target in content:
    content = content.replace(target, method + "\n" + target, 1)
    p.write_text(content, encoding="utf-8")
    print("SUCCESS: setHeadwear inserted!")
else:
    print("ERROR: Target not found")
