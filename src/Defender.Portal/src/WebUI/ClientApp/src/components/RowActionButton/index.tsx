import type { ReactNode } from "react";

import AppTooltip from "src/components/AppTooltip";
import LockedIconButton from "src/components/LockedComponents/LockedIconButtons/LockedIconButton";

export interface RowActionButtonProps {
  tone: "info" | "warning" | "error";
  icon: ReactNode;
  "aria-label": string;
  onClick: () => void;
  tooltip?: ReactNode;
  disabled?: boolean;
}

const RowActionButton = ({ tone, icon, "aria-label": ariaLabel, onClick, tooltip, disabled }: RowActionButtonProps) => {
  const button = (
    <LockedIconButton
      aria-label={ariaLabel}
      color="inherit"
      size="small"
      disabled={disabled}
      sx={(theme) => ({
        color: theme.palette[tone].dark,
        "&:hover": { background: theme.colors[tone].lighter },
      })}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
    >
      {icon}
    </LockedIconButton>
  );

  if (!tooltip) return button;

  return (
    <AppTooltip title={tooltip} describeChild>
      <span>{button}</span>
    </AppTooltip>
  );
};

export default RowActionButton;
