import { Suspense, lazy } from "react";
import { connect } from "react-redux";
import { Navigate, Outlet, type RouteObject } from "react-router";

import SidebarLayout from "src/layouts/SidebarLayout";
import EmptyLayout from "src/layouts/EmptyLayout";

import ErrorBoundary from "src/components/ErrorBoundary";
import SuspenseLoader from "src/components/SuspenseLoader";
import { canAccessMyGarage } from "src/routes/myGarageAccess";
import UserService from "src/services/UserService";
import WelcomeLayout from "./layouts/WelcomeLayout";

if (import.meta.env.DEV) {
  const { installPlannerMockIfRequested } = await import("src/content/appPages/TravelPlanner/mocks/installPlannerMock");
  installPlannerMockIfRequested();
}

const Loader = (Component) => (props) =>
  (
    <ErrorBoundary
      fallbackTitle="This page is temporarily unavailable"
      fallbackDescription="Only this page failed. You can try again or navigate to another area of the portal."
    >
      <Suspense fallback={<SuspenseLoader />}>
        <Component {...props} />
      </Suspense>
    </ErrorBoundary>
  );

// Welcome

const Login = Loader(lazy(() => import("src/content/welcomePages/Login")));
const ResetPassword = Loader(
  lazy(() => import("src/content/welcomePages/ResetPassword"))
);
const Create = Loader(lazy(() => import("src/content/welcomePages/Create")));
const Verification = Loader(
  lazy(() => import("src/content/welcomePages/Verification"))
);
const VerifyEmail = Loader(
  lazy(() => import("src/content/welcomePages/Verification/VerifyEmail"))
);
const TelegramBootstrap = Loader(
  lazy(() => import("src/telegram/TelegramBootstrap"))
);
const TelegramLink = Loader(
  lazy(() => import("src/telegram/TelegramLink"))
);

// Configuration

const AppConfiguration = Loader(
  lazy(() => import("src/content/appPages/Configuration"))
);

// Account

const AccountInfo = Loader(
  lazy(() => import("src/content/appPages/AccountInfo"))
);

// Banking

const Banking = Loader(lazy(() => import("src/content/appPages/Banking")));

// Games

const LotteryHomePage = Loader(
  lazy(() => import("src/content/appPages/Games/Lottery"))
);

const PurchaseLotteryTickets = Loader(
  lazy(() => import("src/content/appPages/Games/Lottery/PurchaseTickets"))
);

// Budget Tracker

const BudgetTrackerDiagramPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/Diagram"))
);

const BudgetTrackerPositionsPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/Positions"))
);

const BudgetTrackerReviewsPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/Review"))
);
const RegularExpensesPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/RegularExpenses/Expenses"))
);
const RegularExpenseReviewsPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/RegularExpenses/Reviews"))
);
const RegularExpensesDiagramPage = Loader(
  lazy(() => import("src/content/appPages/BudgetTracker/RegularExpenses/Diagram"))
);

// Food Advisor

const FoodAdvisorHomePage = Loader(
  lazy(() => import("src/content/appPages/FoodAdvisor"))
);
const FoodAdvisorSessionNewPage = Loader(
  lazy(() => import("src/content/appPages/FoodAdvisor/SessionNew"))
);
const FoodAdvisorSessionReviewPage = Loader(
  lazy(() => import("src/content/appPages/FoodAdvisor/SessionReview"))
);
const FoodAdvisorSessionRecommendationsPage = Loader(
  lazy(() => import("src/content/appPages/FoodAdvisor/SessionRecommendations"))
);
const FoodAdvisorSessionsPage = Loader(
  lazy(() => import("src/content/appPages/FoodAdvisor/Sessions"))
);

// Health Care

const HealthCarePage = Loader(
  lazy(() => import("src/content/appPages/HealthCare"))
);
const HealthCareSharePage = Loader(
  lazy(() => import("src/content/appPages/HealthCare/Share"))
);
const TravelCalendarPage = Loader(
  lazy(() => import("src/content/appPages/TravelCalendar"))
);
const TravelPlannerPage = Loader(
  lazy(() => import("src/content/appPages/TravelPlanner"))
);

export const MY_GARAGE_PLACEHOLDER_MODULE = "src/content/basePages/Status/ComingSoon";
const MyGaragePage = Loader(
  lazy(() => import("src/content/appPages/MyGarage"))
);

export const MyGarageRouteGuard = ({ role }: { role: string }) =>
  canAccessMyGarage(role) ? <Outlet /> : <Navigate to="/home" replace />;

const ConnectedMyGarageRouteGuard = connect((state: any) => ({
  role: UserService.GetHighestRole(state.session?.user?.roles),
}))(MyGarageRouteGuard);

// Home

const HomePage = Loader(lazy(() => import("src/content/appPages/HomePage")));

// Amin Users

const AdminUsersPage = Loader(
  lazy(() => import("src/content/appPages/Admin/Users"))
);

// Status

const Status404 = Loader(
  lazy(() => import("src/content/basePages/Status/Status404"))
);
const Status500 = Loader(
  lazy(() => import("src/content/basePages/Status/Status500"))
);
const StatusComingSoon = Loader(
  lazy(() => import("src/content/basePages/Status/ComingSoon"))
);
const StatusMaintenance = Loader(
  lazy(() => import("src/content/basePages/Status/Maintenance"))
);

const routes: RouteObject[] = [
  {
    path: "",
    element: <EmptyLayout />,
    children: [
      {
        path: "",
        element: <Navigate to="/welcome/login" replace />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "welcome",
    element: <WelcomeLayout />,
    children: [
      {
        path: "login",
        element: <Login />,
      },
      {
        path: "password/reset",
        element: <ResetPassword />,
      },
      {
        path: "create",
        element: <Create />,
      },
      {
        path: "verification",
        element: <Verification />,
      },
      {
        path: "verify-email",
        element: <VerifyEmail />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "telegram",
    element: <TelegramBootstrap />,
  },
  {
    path: "telegram/link",
    element: <TelegramLink />,
  },
  {
    path: "health-care/share",
    element: <EmptyLayout />,
    children: [
      {
        path: ":token",
        element: <HealthCareSharePage />,
      },
      {
        path: "",
        element: <HealthCareSharePage />,
      },
    ],
  },
  {
    path: "status",
    element: <EmptyLayout />,
    children: [
      {
        path: "",
        element: <Navigate to="404" replace />,
      },
      {
        path: "404",
        element: <Status404 />,
      },
      {
        path: "500",
        element: <Status500 />,
      },
      {
        path: "maintenance",
        element: <StatusMaintenance />,
      },
      {
        path: "coming-soon",
        element: <StatusComingSoon />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "home",
    element: <SidebarLayout />,
    children: [
      {
        path: "",
        element: <HomePage />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "banking",
    element: <SidebarLayout />,
    children: [
      {
        path: "",
        element: <Banking />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "budget-tracker",
    element: <SidebarLayout />,
    children: [
      {
        path: "diagram",
        element: <BudgetTrackerDiagramPage />,
      },
      {
        path: "positions",
        element: <BudgetTrackerPositionsPage />,
      },
      {
        path: "reviews",
        element: <BudgetTrackerReviewsPage />,
      },
      {
        path: "regular-expenses",
        children: [
          {
            path: "expenses",
            element: <RegularExpensesPage />,
          },
          {
            path: "reviews",
            element: <RegularExpenseReviewsPage />,
          },
          {
            path: "diagram",
            element: <RegularExpensesDiagramPage />,
          },
          {
            path: "*",
            element: <Status404 />,
          },
        ],
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "games",
    element: <SidebarLayout />,
    children: [
      {
        path: "lottery",
        children: [
          {
            path: "",
            element: <LotteryHomePage />,
          },
          {
            path: "tickets",
            element: <PurchaseLotteryTickets />,
          },
          {
            path: "*",
            element: <Status404 />,
          },
        ],
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "health-care",
    element: <SidebarLayout />,
    children: [
      {
        path: "",
        element: <HealthCarePage />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "travel-calendar",
    element: <SidebarLayout />,
    children: [
      { path: "", element: <TravelCalendarPage /> },
      { path: ":eventId/planner", element: <TravelPlannerPage /> },
      { path: "*", element: <Status404 /> },
    ],
  },
  {
    path: "my-garage",
    element: <SidebarLayout />,
    children: [
      {
        element: <ConnectedMyGarageRouteGuard />,
        children: [
          {
            path: "",
            element: <Navigate to="/my-garage/vehicles" replace />,
          },
          { path: "vehicles", element: <MyGaragePage /> },
          { path: "vehicles/:vehicleId", element: <MyGaragePage /> },
          { path: "vehicles/:vehicleId/maintenance", element: <MyGaragePage /> },
          { path: "vehicles/:vehicleId/history", element: <MyGaragePage /> },
          { path: "vehicles/:vehicleId/insurance", element: <MyGaragePage /> },
          { path: "*", element: <Status404 /> },
        ],
      },
    ],
  },
  {
    path: "admin",
    element: <SidebarLayout />,
    children: [
      {
        path: "users",
        element: <AdminUsersPage />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "configuration",
    element: <SidebarLayout />,
    children: [
      {
        path: "",
        element: <AppConfiguration />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "account",
    element: <SidebarLayout />,
    children: [
      {
        path: "update",
        element: <AccountInfo />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
  {
    path: "food-advisor",
    element: <SidebarLayout />,
    children: [
      {
        path: "",
        element: <FoodAdvisorHomePage />,
      },
      {
        path: "session/new",
        element: <FoodAdvisorSessionNewPage />,
      },
      {
        path: "session/:sessionId/review",
        element: <FoodAdvisorSessionReviewPage />,
      },
      {
        path: "session/:sessionId/recommendations",
        element: <FoodAdvisorSessionRecommendationsPage />,
      },
      {
        path: "sessions",
        element: <FoodAdvisorSessionsPage />,
      },
      {
        path: "*",
        element: <Status404 />,
      },
    ],
  },
];

export default routes;
