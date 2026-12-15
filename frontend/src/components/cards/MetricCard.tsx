import type { LucideIcon } from "lucide-react";

interface MetricCardProps {
  title: string;
  value: string;
  description: string;
  icon: LucideIcon;
  tone?: "default" | "positive" | "negative" | "warning";
}

export default function MetricCard({
  title,
  value,
  description,
  icon: Icon,
  tone = "default",
}: MetricCardProps) {

  return (
    <article className={`metric-card ${tone}`}>

      <div className="metric-header">
        <span>{title}</span>

        <div className="metric-icon">
          <Icon size={19} />
        </div>
      </div>

      <div className="metric-value">
        {value}
      </div>

      <p className="metric-description">
        {description}
      </p>

    </article>
  );
}
