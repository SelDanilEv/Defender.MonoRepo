import type { SvgIconProps } from "@mui/material";
import DirectionsWalkIcon from "@mui/icons-material/DirectionsWalk";
import DirectionsBikeIcon from "@mui/icons-material/DirectionsBike";
import DirectionsCarIcon from "@mui/icons-material/DirectionsCar";
import LocalTaxiIcon from "@mui/icons-material/LocalTaxi";
import DirectionsBusIcon from "@mui/icons-material/DirectionsBus";
import AirportShuttleIcon from "@mui/icons-material/AirportShuttle";
import TrainIcon from "@mui/icons-material/Train";
import SubwayIcon from "@mui/icons-material/Subway";
import TramIcon from "@mui/icons-material/Tram";
import FlightIcon from "@mui/icons-material/Flight";
import DirectionsBoatIcon from "@mui/icons-material/DirectionsBoat";
import CommuteIcon from "@mui/icons-material/Commute";
import MoreHorizIcon from "@mui/icons-material/MoreHoriz";
import type { ComponentType } from "react";
import type { TransportMode } from "src/api/travelItinerary";

export const TRANSPORT_MODE_ICONS: Record<TransportMode, ComponentType<SvgIconProps>> = {
  Walk: DirectionsWalkIcon,
  Bicycle: DirectionsBikeIcon,
  Car: DirectionsCarIcon,
  Taxi: LocalTaxiIcon,
  Bus: DirectionsBusIcon,
  Transfer: AirportShuttleIcon,
  Train: TrainIcon,
  Metro: SubwayIcon,
  Tram: TramIcon,
  Flight: FlightIcon,
  Ferry: DirectionsBoatIcon,
  Rideshare: CommuteIcon,
  Other: MoreHorizIcon,
};

export const TransportModeIcon = ({ mode, ...props }: SvgIconProps & { mode: TransportMode }) => {
  const Icon = TRANSPORT_MODE_ICONS[mode];
  return <Icon data-testid={`mode-icon-${mode}`} {...props} />;
};
