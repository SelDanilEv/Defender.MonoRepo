import i18next from "i18next";
import { initReactI18next } from "react-i18next";

import store from "src/state/store";

import en from "src/localization/en/en.json";
import en_home from "src/localization/en/home.json";
import en_error from "src/localization/en/error.json";
import en_lottery from "src/localization/en/lottery.json";
import en_sidebar_menu from "src/localization/en/sidebar_menu.json";
import en_welcome from "src/localization/en/welcome.json";
import en_budgetTracker from "src/localization/en/budgetTracker.json";
import en_foodAdvisor from "src/localization/en/foodAdvisor.json";
import en_healthCare from "src/localization/en/healthCare.json";
import en_travelCalendar from "src/localization/en/travelCalendar.json";
import en_myGarage from "src/localization/en/myGarage.json";
import en_travelPlanner from "src/localization/en/travelPlanner.json";

import ru from "src/localization/ru/ru.json";
import ru_home from "src/localization/ru/home.json";
import ru_error from "src/localization/ru/error.json";
import ru_lottery from "src/localization/ru/lottery.json";
import ru_sidebar_menu from "src/localization/ru/sidebar_menu.json";
import ru_welcome from "src/localization/ru/welcome.json";
import ru_budgetTracker from "src/localization/ru/budgetTracker.json";
import ru_foodAdvisor from "src/localization/ru/foodAdvisor.json";
import ru_healthCare from "src/localization/ru/healthCare.json";
import ru_travelCalendar from "src/localization/ru/travelCalendar.json";
import ru_myGarage from "src/localization/ru/myGarage.json";
import ru_travelPlanner from "src/localization/ru/travelPlanner.json";

const resources: any = {
  en: {
    translation: en,
    home: en_home,
    error: en_error,
    lottery: en_lottery,
    sidebar_menu: en_sidebar_menu,
    welcome: en_welcome,
    budgetTracker: en_budgetTracker,
    foodAdvisor: en_foodAdvisor,
    healthCare: en_healthCare,
    travelCalendar: en_travelCalendar,
    myGarage: en_myGarage,
    travelPlanner: en_travelPlanner,
  },
  ru: {
    translation: ru,
    home: ru_home,
    error: ru_error,
    lottery: ru_lottery,
    sidebar_menu: ru_sidebar_menu,
    welcome: ru_welcome,
    budgetTracker: ru_budgetTracker,
    foodAdvisor: ru_foodAdvisor,
    healthCare: ru_healthCare,
    travelCalendar: ru_travelCalendar,
    myGarage: ru_myGarage,
    travelPlanner: ru_travelPlanner,
  },
};

i18next.use(initReactI18next).init({
  resources: resources,
  lng: store.getState().session.language,
  supportedLngs: ["en", "ru"],
  interpolation: {
    escapeValue: false,
  },
  debug: false,
  // disable debug for production
});

export default i18next;
