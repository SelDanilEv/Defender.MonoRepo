import { ListItem } from "@mui/material";
import { useContext } from "react";
import { NavLink as RouterLink } from "react-router";
import LockedButton from "src/components/LockedComponents/LockedButton/LockedButton";
import { SidebarContext } from "src/contexts/SidebarContext";

const MenuItem = (props: any) => {
  const { closeSidebar } = useContext(SidebarContext);

  return (
    <ListItem>
      <LockedButton
        disableRipple
        component={RouterLink}
        onClick={closeSidebar}
        to={props.to}
        startIcon={props.icon}
        sx={{ fontSize: 15, lineHeight: 1.2 }}
      >
        {props.text}
      </LockedButton>
    </ListItem>
  );
};

export default MenuItem;
