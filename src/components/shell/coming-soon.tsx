import { Card } from "@/components/ui/card";
import { Pill } from "@/components/ui/pill";
import { ScreenHeader } from "./screen-header";

/** Placeholder for tabs that are built in later phases. Removed as each ships. */
export function ComingSoon({
  title,
  subtitle,
  phase,
  note,
}: {
  title: string;
  subtitle: string;
  phase: number;
  note: string;
}) {
  return (
    <>
      <ScreenHeader title={title} subtitle={subtitle} />
      <Card tone="wash" pad="lg" className="flex flex-col items-start gap-3">
        <Pill>Phase {phase}</Pill>
        <p className="text-body text-navy">{note}</p>
      </Card>
    </>
  );
}
