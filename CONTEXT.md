# Glossary

The words this project uses with one fixed meaning. The decisions behind them are in
[ADR-012](docs/decisions/ADR-012-win98-workstation-cinematic-redesign.md) and
[ADR-016](docs/decisions/ADR-016-the-figure-speaks-and-the-room-empties.md).

| Term | Meaning | Not to be confused with |
|---|---|---|
| **Chapter** | A stretch of scroll with one subject. There are six, and the dock is index 4. Defined in `src/lib/chapters.ts`. | A stop. A chapter may hold several. |
| **Stop** | A composed camera frame where the page may come to rest, with at most one line. The page always settles on one. | A steering key, which only guides the camera round something and is never rested on. |
| **Line** | One sentence or two the figure says. All of them live in `src/lib/introScript.ts`; every claim must be supported by the resume. | Boot text, which the machine says. |
| **Bubble** | The comic speech balloon that shows a line. A page element, not part of the 3D scene. One at a time. | A Win98 window or dialog. |
| **Ending** | What plays after Shut Down: he and the cats leave, then the contact card. Runs on time, not scroll. | Sign-off, which is the last chapter and is scrolled to. |
| **Dock** | The point where the camera fills the frame with the screen and the painted desktop becomes live page elements. Scroll is suspended while docked. | The Win98 taskbar. |
| **Static floor** | The plain, complete, 2D page under the experience, for search engines, reduced motion and machines that decline the 3D. | The room's floor. |
| **Power button** | The round, lit button the visitor clicks to start. A page element drawn over the small 3D switch on the tower, which his finger presses. | The taskbar's Start button. |
| **Record card** | The small album cover (BROKEN PIPELINE, *Nine Lives*) beside his head while the track is audible. A page element. | A bubble, which carries his words. |
| **Track** | The metal music from his headphones, heard only near his head. | The startup and shutdown tunes, which the machine plays. |
