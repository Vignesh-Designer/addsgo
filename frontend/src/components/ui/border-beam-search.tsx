
"use client";

import React from "react";
import styles from "./border-beam-search.module.css";

export type BorderBeamSize = "line" | number;
export type BorderBeamColorVariant = "colorful" | "primary" | "white";
export type BorderBeamTheme = "light" | "dark";

export interface BorderBeamProps {
  children: React.ReactNode;
  size?: BorderBeamSize;
  colorVariant?: BorderBeamColorVariant;
  duration?: number;
  borderRadius?: number;
  className?: string;
}

export function BorderBeam({
  children,
  size = "line",
  colorVariant = "colorful",
  duration = 6,
  borderRadius = 24,
  className = "",
}: BorderBeamProps) {
  return (
    <div
      className={`${styles.borderBeam} ${styles[colorVariant]} ${className}`}
      style={{
        borderRadius: `${borderRadius}px`,
        ["--beam-duration" as string]: `${duration}s`,
        ["--beam-width" as string]:
          typeof size === "number" ? `${size}px` : "30%",
      }}
    >
      <div className={styles.beamContent}>{children}</div>
    </div>
  );
}

export default BorderBeam;
