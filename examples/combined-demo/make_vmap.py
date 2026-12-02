"""Generate the Framework Arena bootstrap vmap.

Contains:
  - point_script      arena_controller  -> scripts/vscripts/build/arena.vjs
  - custom_hud_layout arena_hud         -> panorama/layout/custom_game/arena_hud.vxml
  - 4 prop_dynamic    npc_slot_0..3     (the NPC module re-places them on round start)

    python examples/combined-demo/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "arena_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

NPC_MODEL = "characters/models/ctm_heavy/ctm_heavy.vmdl"
SLOTS = 4

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "arena_controller",
            "cs_script": "scripts/vscripts/build/arena.vjs",
        },
        origin=(0, 0, 0),
    )
)

# The panel is invisible until the player types !arena, but the entity must exist
# or nothing renders at all.
m.attach(
    m.new_entity(
        "custom_hud_layout",
        {
            "targetname": "arena_hud",
            "layout": "panorama/layout/custom_game/arena_hud.vxml",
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

print(
    {
        "saved": str(OUT),
        "bytes": len(data),
        "entities": 2 + SLOTS,
        "model": NPC_MODEL,
    }
)
