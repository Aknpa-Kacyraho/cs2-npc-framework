"""Generate the third-party-min bootstrap vmap.

  point_script      toast_controller -> scripts/vscripts/build/toast.vjs
  custom_hud_layout toast_hud        -> panorama/layout/custom_game/toast.vxml
  prop_dynamic      npc_slot_0..1    -> two NPCs

    python examples/third-party-min/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "toast_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

NPC_MODEL = "characters/models/ctm_heavy/ctm_heavy.vmdl"
SLOTS = 2

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "toast_controller",
            "cs_script": "scripts/vscripts/build/toast.vjs",
        },
        origin=(0, 0, 0),
    )
)

m.attach(
    m.new_entity(
        "custom_hud_layout",
        {
            "targetname": "toast_hud",
            "layout": "panorama/layout/custom_game/toast.vxml",
            "observable": "0",
        },
        origin=(0, 0, 0),
    )
)

for i in range(SLOTS):
    m.attach(
        m.new_entity(
            "prop_dynamic",
            {
                "targetname": "npc_slot_" + str(i),
                "model": NPC_MODEL,
                "solid": "2",
            },
            origin=(0, 0, 64),
        )
    )

OUT.parent.mkdir(parents=True, exist_ok=True)
data, _ = m._encode()
OUT.write_bytes(data)

print({"saved": str(OUT), "bytes": len(data), "entities": 2 + SLOTS})
