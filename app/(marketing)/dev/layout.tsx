import type { ReactNode } from "react";

// Lab styles load here and nowhere else. They used to be imported by
// app/globals.css, which meant a syntax error in a wood experiment took every
// product route down with it (2026-08-22 → 2026-12-11). See features/labs/README.md.
import "@/features/labs/styles/progression-skins.css";
import "@/features/labs/styles/wood-textures.css";
import "@/features/labs/styles/material-system.css";

export default function LabsLayout({ children }: { children: ReactNode }) {
  return children;
}
