"""Generate the weapon demo bootstrap vmap.

The vmap only needs a point_script; the weapon module does not use NPC entities.

    python examples/basic-weapon/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "weapon_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "weapon_demo_controller",
            "cs_script": "scripts/vscripts/build/weapondemo.vjs",
        },
        origin=(0, 0, 0),
    )
)

OUT.parent.mkdir(parents=True, exist_ok=True)
data, _ = m._encode()
OUT.write_bytes(data)

print({"saved": str(OUT), "bytes": len(data), "entities": 1})
