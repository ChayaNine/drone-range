# Changelog

## 1.1.0 (December 2026)

**New looks and build options.** Every option is optional in a drone file, so older files load unchanged.

- Two new airframes: **deadcat** (front props swept out of the camera's view) and **X12 coaxial** (twelve rotors on six arms).
- Four new hull shapes: moulded **shell** (now the default for multirotors), FPV **racing plate**, **open frame** and **hex hull**.
- **Arms:** round tube, square tube, flat plate or folding.
- **Rotor guards:** hoop guards or full ducts. Ducts add about 12% static thrust and are quieter, but cost mass and drag.
- **Landing gear:** tripod and floats join skids, legs and rails.
- **Cameras:** 3-axis gimbal, FPV camera, visual + thermal, or cinema.
- **LED lights** in the accent colour. They draw 4 W and make the drone easier to spot.
- **Paint:** 7 new patterns (exposed carbon, woodland camo, chevron, racing stripes, tiger, checker, fade), metallic and chrome finishes, and prop colours.
- **Realism:** clear-coat paint with panel seams, woven carbon on carbon frames, brushed aluminium, aerofoil propellers with real twist and planform, spoked motor bells, a 3-axis gimbal, tubular skids, sensors, vents and battery LEDs. Every detail is generated from the file, with no image textures.
- Two new bundled drones: **Pocket Whoop** and **Mako Deadcat**. Hornet FPV is now an open-frame FPV build.
- The loader checks the new fields, and also rejects proportions outside 0 to 2 and antenna counts above 4.
- New generated table in docs/DRONE_FORMAT.md listing every choice, built from `src/engine/options.ts`.
- End screen: **Copy score** puts a short result on the clipboard.
- Library code is split into separate cached chunks (three.js, React Three Fiber, React).

## 1.0.0 (November 2026)

First open-source release.
