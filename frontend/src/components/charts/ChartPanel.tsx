import { useState, useEffect, type ReactNode } from "react";
export {
  chartColors,
  chartHeights,
  chartTooltipStyle,
  chartTypography,
} from "./chartTheme";

interface ChartPanelProps {
  title: string;
  exportData?: unknown;
  reset?: () => void;
  description: string;
  ariaLabel: string;
  children?: ReactNode;
  actions?: ReactNode;
  emptyMessage?: string;
  visualRole?: "img" | "group";
  className?: string;
}

export default function ChartPanel({
  title, exportData, reset,
  description,
  ariaLabel,
  children,
  actions,
  emptyMessage,
  visualRole = "img",
  className = "",
}: ChartPanelProps) {
  const [expanded,setExpanded] = useState(false);
  useEffect(() => {
    if (!expanded) return;
    const close = (event: KeyboardEvent) => {
      if (event.key === "Escape") setExpanded(false);
    };
    window.addEventListener("keydown", close);
    return () => window.removeEventListener("keydown",close);
  },[expanded]);

  function download() {
    const link = document.createElement("a");
    link.href = URL.createObjectURL(new Blob([JSON.stringify(exportData,null,2)],{type:"application/json"}));
    link.download = title + ".json";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href),1000);
  }
  return (
    <figure className={`panel chart-panel ${expanded ? "expanded" : ""} ${className}`.trim()}>
      <figcaption className="chart-heading">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="chart-tools">
          {reset && <button onClick={reset}>Restore defaults</button>}
          {exportData != null && <button onClick={download}>Export JSON</button>}
          <button aria-pressed={expanded} onClick={() => setExpanded(!expanded)}>
            {expanded ? "Exit fullscreen" : "Fullscreen"}
          </button>
        </div>
        {actions}
      </figcaption>

      {emptyMessage ? (
        <div className="chart-empty" role="status">
          {emptyMessage}
        </div>
      ) : (
        <div
          className="chart-visual"
          role={visualRole}
          aria-label={ariaLabel}
        >
          {children}
        </div>
      )}
    </figure>
  );
}
