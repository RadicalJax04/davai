Shop Floor 3D - people (P01..P11)
=================================
Built 19 Dec 2026 with Blender 5.3 (flatpak, headless) + MPFB 2.0.18 (MakeHuman plugin), MakeHuman CC0 system assets
only, same method as prototypes/B2/models/worker.glb. people.json lists file, height, sex, anims, frame counts, tris,
bytes and the assets used per person.

Contract (identical to worker.glb)
- glTF y-up, metres; shoe soles at y=0; faces +Z; root node "<ID>_rig" (the armature) at the origin, no transform.
- MPFB "game_engine" rig, 53 bones (Root, pelvis, spine_01..03, neck_01, head, clavicle/upperarm/lowerarm/hand _l/_r,
  thigh/calf/foot/ball _l/_r, 3-joint fingers). Root is never animated.
- One skinned mesh "<ID>", max 4 influences, 4 primitives max: materials "skin", "clothes", "hair" (alphaMode MASK,
  double-sided), "lens" (only people with safety glasses; alphaMode BLEND, alpha 0.16, double-sided).
- Textures embedded, all 1024x1024: skin base colour + normal (JPEG), clothes atlas base colour + normal (JPEG)
  + metallic-roughness (PNG, G = roughness, B = metallic), hair atlas RGBA PNG (hair + eyebrows + eyelashes)
  (+ hair normal only for short02).
- 19.3k-21.6k triangles each, 2.5-3.6 MB each.

Animations (glTF animations = Blender actions), 30 fps, all looping (last frame == first frame), baked to FK on all bones:
  idle  7.2 s / 217 frames  breathing, weight shift with planted feet (IK baked), arm sway, head looks (as worker.glb)
  walk  1.0-1.1 s / 31-34 frames per full cycle (cadence scales a little with leg length; see people.json anim_frames),
        IN PLACE for 1.35 m/s: no forward root/pelvis travel. Heel strike -> foot roll -> heel rise/toe-off (toes stay
        on the floor), swing with knee bend and toe clearance, pelvis bob (from a leg-reach solve) + lateral shift +
        yaw + swing-side drop, chest counter-rotation, opposite arm swing with elbow bend, head steady.
        Move the node at 1.35 m/s while it plays; at other speeds scale timeScale by speed/1.35.
  work  5.0 s / 151 frames  standing at a bench/machine: slight forward lean, head down to the hands, hands at
        ~0.62 x height in front, right hand small circular/tapping motions + one reach to the right per loop,
        left hand holding.
  talk  5.0 s / 151 frames  idle stance, right/left hand open-palm gestures with beats, head nods and tilts.
  sit   4.0 s / 121 frames  seated at a desk: hips (thigh joints) at ~0.48 m x height/1.75 above the floor, 0.10 m
        behind the root, feet planted, forearms forward at desk height (~0.74 m), slight breathing. The model is
        posed relative to its own origin - put the origin ~0.10 m in front of the chair seat centre.
Feet: soles are at y=0 in the rest pose; during idle/work/talk they dip <= 3 mm, during walk <= 8 mm at toe-off.

People (see people.json "notes" for the exact skins/hair/clothes)
  P01 Gene      M 1.80  grey hair, olive canvas jacket over plaid shirt, dark denim, brown shoes
  P02 Denise    F 1.66  ash-brown bob, slate-blue pinstripe blouse, charcoal skirt, dark socks + black shoes
  P03 Nolan     M 1.83  brown hair, khaki work shirt, olive work pants, safety glasses
  P04 Tammy     F 1.62  honey-blonde bob, magenta-pink tee, jeans, white sneakers
  P05 Dusty     M 1.86  light-brown hair, red tee, jeans, blue sneakers
  P06 Ivan      M 1.78  dark-brown hair, navy work shirt (like worker.glb), charcoal pants, safety glasses
  P07 Luis      M 1.72  black hair, tan (mixed) skin, teal long-sleeve tee, jeans, safety glasses
  P08 Shelby    F 1.68  auburn ponytail, mustard tee, black jeans, white sneakers, safety glasses
  P09 Joelle    F 1.71  dark-brown braid, purple button work shirt, dark grey jeans, safety glasses
  P10 Rick      M 1.75  salt-and-pepper hair, burgundy pinstripe shirt, khaki trousers, brown shoes
  P11 Butch     M 1.73  white hair, brown duck bib overalls over grey tee, safety glasses
Tee-shirt logos of the pack textures were removed (solid dye x pack AO); socks of the shoe assets were darkened
(they poke through some trouser hems).

Regenerate
  cd game/_build/mh ; ./build_all.sh            (all people; or ./build_all.sh P04 P07)
  Per person: bl.sh s1_person.py ID ; bl.sh s2_person.py ID ; python3 -I tex_people.py ID ; bl.sh s3_person.py ID [idle,walk,...]
  then python3 -I finalize.py (re-imports every glb, writes people.json + check/verify.json).
  Everything per person is driven by game/_build/mh/people_spec.json (phenotype, skin blend, hair + colour, clothes,
  recolour regions, glasses). Check renders: render_people.py (lineup / single), render_anim.py (action contact
  sheet), montage.py; images in game/_build/mh/check/.

Licence
-------
All MakeHuman system assets used (base mesh/targets/rig data shipped in MPFB, skins, eyes, eyebrows, eyelashes, hair,
clothes, shoes) are CC0. Source of the licence statement:
- every asset file header, e.g. assets/clothes/male_worksuit01/male_worksuit01.mhclo, bob01.mhmat and MPFB's
  data/3dobjs/base.obj: "This asset was explicitly released as CC0 in september 2020. The license text for CC0 can be
  found in the root of this repository." (copyright holders at release: Data Collection AB, Joel Palmius, Jonas Hauquier)
- assets/packs/makehuman_system_assets.json: every entry has "license": "CC0", "author": "makehuman_system".
The MPFB add-on code itself is GPL-3.0-or-later; that covers the tool, not its output. The safety glasses geometry,
recoloured textures and animations were made here - CC0 as well.

Known limitations
- No teeth/tongue; hair is the MakeHuman alpha-tested hair-cap style. Some women share a clothes mesh
  (female_casualsuit01: Tammy, Shelby) - they differ by colour, hair, build and height.
- The walk stride is fixed by speed (1.44 m per cycle), so the shortest people walk with a little more knee bend.
- sit has no chair; hands rest in the air at desk height if there is no desk.
