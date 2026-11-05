import { Tooltip, TooltipProps } from "@mui/material";

const AppTooltip = ({ arrow = true, ...props }: TooltipProps) => (
  <Tooltip arrow={arrow} {...props} />
);

export default AppTooltip;
