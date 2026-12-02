"""Generate the minimal bootstrap vmap for examples/basic_npc.

Requires the local `cs2-map-mcp` helpers (not shipped with this repo) to author
DMX. The produced .vmap is checked in, so end users only need Hammer or
`resourcecompiler` to compile it.

    python examples/basic_npc/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "npc_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

# Built-in CS2 model: no addon resources required to try the framework.
NPC_MODEL = "characters/models/ctm_heavy/ctm_heavy.vmdl"
SLOTS = 4

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "npc_controller",
            "cs_script": "scripts/vscripts/build/npc_bootstrap.vjs",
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
        "entities": 1 + SLOTS,
        "model": NPC_MODEL,
    }
)
