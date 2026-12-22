import type { ReactNode } from "react";
import { configureStore } from "@reduxjs/toolkit";
import { Provider } from "react-redux";

const store = configureStore({ reducer: { loading: () => ({ loading: false }) } });

const LoadingStoreProvider = ({ children }: { children: ReactNode }) => <Provider store={store}>{children}</Provider>;

export default LoadingStoreProvider;
