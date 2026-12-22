import { MobileDatePicker } from "@mui/x-date-pickers";
import type { DatePickerProps } from "@mui/x-date-pickers/DatePicker";

import withLoadingLock from "../withLoadingLock";

export default withLoadingLock<DatePickerProps>(MobileDatePicker);
