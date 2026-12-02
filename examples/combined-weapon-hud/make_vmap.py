"""Generate the combined-weapon-hud bootstrap vmap.

  point_script      dmg_controller -> scripts/vscripts/build/dmg.vjs
  custom_hud_layout dmg_hud        -> panorama/layout/custom_game/dmg.vxml

No NPC: this example is Weapon + HUD only.

    python examples/combined-weapon-hud/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "dmg_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "dmg_controller",
            "cs_script": "scripts/vscripts/build/dmg.vjs",
        },
        origin=(0, 0, 0),
    )
)

m.attach(
    m.new_entity(
        "custom_hud_layout",
        {
            "targetname": "dmg_hud",
            "layout": "panorama/layout/custom_game/dmg.vxml",
            "observable": "0",
        },
        origin=(0, 0, 0),
    )
)

OUT.parent.mkdir(parents=True, exist_ok=True)
data, _ = m._encode()
OUT.write_bytes(data)

print({"saved": str(OUT), "bytes": len(data), "entities": 2})
