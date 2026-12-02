"""Generate the HUD demo bootstrap vmap.

The important part: a `custom_hud_layout` entity must exist in the map.
Dropping the .xml into the addon is not enough — without this entity the
layout is never instantiated and nothing appears on screen.

    python examples/basic-hud/make_vmap.py
"""
import sys
from pathlib import Path

CS2 = Path(r"D:\Soft\Steam\steamapps\common\Counter-Strike Global Offensive")
SRC_CODE = Path(r"D:\Works\CS2\_workshop_analysis\release\tools\cs2-map-mcp\src")
OUT = Path(__file__).resolve().parent / "maps" / "hud_bootstrap.vmap"

sys.path.insert(0, str(SRC_CODE))
from cs2map.vmap import VMap  # noqa: E402

m = VMap.from_template(CS2, "empty")

m.attach(
    m.new_entity(
        "point_script",
        {
            "targetname": "hud_demo_controller",
            "cs_script": "scripts/vscripts/build/huddemo.vjs",
        },
        origin=(0, 0, 0),
    )
)

# 关键实体：没有它 HUD 不会出现
m.attach(
    m.new_entity(
        "custom_hud_layout",
        {
            "targetname": "npc_hud_controller",
            "layout": "panorama/layout/custom_game/npc_hud.vxml",
            "observable": "0",
        },
        origin=(0, 0, 0),
    )
)

OUT.parent.mkdir(parents=True, exist_ok=True)
data, _ = m._encode()
OUT.write_bytes(data)

print({"saved": str(OUT), "bytes": len(data), "entities": 2})
