import dayjs from "dayjs";

export const currentMonth = (): string => dayjs().format("YYYY-MM");
