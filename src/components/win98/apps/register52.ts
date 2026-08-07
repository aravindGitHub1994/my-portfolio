// 5.2 chunk entry (ADR-012 §8): dynamic-imported by lazyApps on first
// open of WordPad / Notepad / Add-Remove Programs.

import { registerApp } from "../shell/appDefs";
import { WordPad } from "./WordPad";
import { Notepad } from "./Notepad";
import { AddRemovePrograms } from "./AddRemovePrograms";
import { HowIBuiltThis } from "./HowIBuiltThis";

registerApp("wordpad", WordPad);
registerApp("notepad", Notepad);
registerApp("add-remove", AddRemovePrograms);
// Slice 10. Rides this chunk rather than a register55 of its own: it is
// WordPad-shaped, opens from the same kind of icon, and adding a chunk for
// one component would cost a round trip to save nothing.
registerApp("how-i-built-this", HowIBuiltThis);
