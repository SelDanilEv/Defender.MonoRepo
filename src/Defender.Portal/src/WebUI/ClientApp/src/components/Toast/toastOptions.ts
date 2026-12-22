import type { ToastOptions } from "react-toastify";

const toastOptions = (autoClose: number): ToastOptions => ({
  position: "top-right",
  autoClose,
  hideProgressBar: false,
  closeOnClick: true,
  pauseOnHover: true,
  draggable: true,
  progress: undefined,
});

export default toastOptions;
