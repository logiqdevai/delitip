"use client";

import { type FC } from "react";
import { Info } from "lucide-react";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";

// A label followed by an info icon whose tooltip explains, in plain words,
// how the figure next to it is calculated.
export const LabelWithTooltip: FC<{ label: string; explanation: string }> = ({
  label,
  explanation,
}) => (
  <span className="inline-flex items-center gap-1">
    {label}
    <Tooltip>
      <TooltipTrigger
        aria-label={explanation}
        className="text-zinc-300 hover:text-zinc-500"
      >
        <Info className="size-3" />
      </TooltipTrigger>
      <TooltipContent className="max-w-xs">{explanation}</TooltipContent>
    </Tooltip>
  </span>
);
