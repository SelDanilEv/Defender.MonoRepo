import type { ReactNode } from "react";

import useUtils from "src/appUtils";
import Label from "src/components/Label";

const statusAppearance = {
  error: { color: "error", defaultTextKey: "Error" },
  pending: { color: "info", defaultTextKey: "Pending" },
  success: { color: "success", defaultTextKey: "Success" },
  warning: { color: "warning", defaultTextKey: "Warning" },
} as const;

export interface StatusLabelProps {
  status: keyof typeof statusAppearance;
  text?: ReactNode;
  children?: ReactNode;
}

const StatusLabel = ({ status, text, children }: StatusLabelProps) => {
  const u = useUtils();
  const { color, defaultTextKey } = statusAppearance[status];

  return (
    <Label color={color}>
      <b>{children || text || u.t(defaultTextKey)}</b>
    </Label>
  );
};

export default StatusLabel;
