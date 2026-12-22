import { toast } from "react-toastify";

import toastOptions from "./toastOptions";

const WarningToast = async (message: string) => {
  return toast.warning(message, toastOptions(4000));
};

export default WarningToast;
