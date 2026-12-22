import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";
import { alpha, useTheme } from "@mui/material/styles";
import useMediaQuery from "@mui/material/useMediaQuery";
import {
  Box,
  Button,
  Chip,
  Collapse,
  Divider,
  IconButton,
  LinearProgress,
  Paper,
  Skeleton,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import AddIcon from "@mui/icons-material/Add";
import DeleteOutlineIcon from "@mui/icons-material/DeleteOutlined";
import CalendarMonthIcon from "@mui/icons-material/CalendarMonth";
import NavigateBeforeIcon from "@mui/icons-material/NavigateBefore";
import NavigateNextIcon from "@mui/icons-material/NavigateNext";
import KeyboardDoubleArrowLeftIcon from "@mui/icons-material/KeyboardDoubleArrowLeft";
import KeyboardDoubleArrowRightIcon from "@mui/icons-material/KeyboardDoubleArrowRight";

import { touchTargetLayout } from "src/components/Buttons/buttonLayouts";
import FormDialog from "src/components/FormDialog";
import LockedCheckbox from "src/components/LockedComponents/LockedCheckbox/LockedCheckbox";
import LockedIconButton from "src/components/LockedComponents/LockedIconButtons/LockedIconButton";
import { pagePaddingLayout } from "src/components/layouts/pageLayouts";
import { formatMoney } from "./formatMoney";
import { MonthGrid } from "./components/MonthGrid";
import { EventDrawer } from "./components/EventDrawer";
import { InvitationPanel } from "./components/InvitationPanel";
import { useTravelCalendar } from "./hooks/useTravelCalendar";
import { addCalendarMonths, calendarMonths, currentCalendarMonth, visibleCalendarMonthCount } from "./monthNavigation";

const Panel = ({ children, ...props }: any) => (
  <Paper
    elevation={0}
    {...props}
    sx={{
      p: 2.2,
      borderRadius: "20px",
      bgcolor: "var(--tc-panel)",
      border: "1px solid var(--tc-border)",
      backdropFilter: "blur(18px)",
      ...(props.sx || {}),
    }}
  >
    {children}
  </Paper>
);

export default function TravelCalendarPage() {
  const navigate = useNavigate();
  const { t, i18n } = useTranslation();
  const theme = useTheme();
  const laptop = useMediaQuery(theme.breakpoints.up("md"));
  const locale = i18n.language === "ru" ? "ru-RU" : "en-US";
  const visibleMonthCount = visibleCalendarMonthCount(laptop);
  const [firstMonth, setFirstMonth] = useState(currentCalendarMonth);
  const state = useTravelCalendar(visibleMonthCount);
  const { calendar, ensureMonths } = state;
  const [tripDialog, setTripDialog] = useState(false);
  const [tripTitle, setTripTitle] = useState("");
  const [packing, setPacking] = useState("");
  const [budgetOpen, setBudgetOpen] = useState(false);
  const visibleMonths = useMemo(() => calendarMonths(firstMonth, visibleMonthCount), [firstMonth, visibleMonthCount]);

  useEffect(() => {
    if (calendar) {
      ensureMonths(visibleMonths);
    }
  }, [calendar, ensureMonths, visibleMonths]);

  const moveMonths = (direction: -1 | 1, count = 1) => {
    const nextFirstMonth = addCalendarMonths(firstMonth, direction * count);
    const enteringMonths = direction > 0
      ? calendarMonths(addCalendarMonths(firstMonth, visibleMonthCount), count)
      : calendarMonths(nextFirstMonth, count);
    setFirstMonth(nextFirstMonth);
    ensureMonths(enteringMonths);
  };

  if (state.loading) {
    return (
      <Box sx={{
        p: 4
      }}>
        <Skeleton height={130} sx={{ borderRadius: 5 }} />
        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { md: "360px 1fr" },
            gap: 2,
            mt: 2
          }}>
          <Skeleton height={500} />
          <Skeleton height={500} />
        </Box>
      </Box>
    );
  }

  if (!calendar) {
    return (
      <Box sx={{
        p: 4,
        display: "flex",
        justifyContent: "center",
      }}>
        <Button onClick={state.retry}>{t("travelCalendar:retry")}</Button>
      </Box>
    );
  }

  const dark = theme.palette.mode === "dark";
  const queued = calendar.events.filter(
    (item) => item.isMustVisit && !item.startDate && item.canEdit
  );
  const scheduled = calendar.events.filter((item) => item.startDate);
  const pendingInvites = calendar.events.filter(
    (item) => item.myParticipationStatus === "Pending"
  ).length;
  const eventTypes = [
    {
      type: "OvernightTrip",
      color: theme.colors.success.main,
      icon: "🚗",
      title: t("travelCalendar:legend.OvernightTrip.title"),
      note: t("travelCalendar:legend.OvernightTrip.note"),
    },
    {
      type: "DayTrip",
      color: theme.colors.warning.main,
      icon: "☀️",
      title: t("travelCalendar:legend.DayTrip.title"),
      note: t("travelCalendar:legend.DayTrip.note"),
    },
    {
      type: "Event",
      color: theme.colors.primary.main,
      icon: "🎉",
      title: t("travelCalendar:legend.Event.title"),
      note: t("travelCalendar:legend.Event.note"),
    },
    {
      type: "Rest",
      color: theme.colors.info.main,
      icon: "🌿",
      title: t("travelCalendar:legend.Rest.title"),
      note: t("travelCalendar:legend.Rest.note"),
    },
    {
      type: "Family",
      color: theme.colors.category.family,
      icon: "💗",
      title: t("travelCalendar:legend.Family.title"),
      note: t("travelCalendar:legend.Family.note"),
    },
  ];
  const variables: any = dark
    ? {
        "--tc-bg": theme.palette.background.default,
        "--tc-panel": alpha(theme.palette.background.paper, 0.78),
        "--tc-drawer": alpha(theme.palette.background.paper, 0.92),
        "--tc-text": theme.palette.text.primary,
        "--tc-muted": theme.palette.text.secondary,
        "--tc-border": theme.colors.alpha.trueWhite["10"],
        "--tc-accent": theme.colors.primary.main,
        "--tc-accent-soft": alpha(theme.colors.primary.main, 0.16),
        "--tc-weekend": theme.colors.alpha.trueWhite["5"],
      }
    : {
        "--tc-bg": theme.palette.background.default,
        "--tc-panel": alpha(theme.palette.background.paper, 0.92),
        "--tc-drawer": theme.palette.background.paper,
        "--tc-text": theme.palette.text.primary,
        "--tc-muted": theme.palette.text.secondary,
        "--tc-border": alpha(theme.palette.text.primary, 0.1),
        "--tc-accent": theme.colors.primary.main,
        "--tc-accent-soft": alpha(theme.colors.primary.main, 0.12),
        "--tc-weekend": alpha(theme.colors.warning.main, 0.08),
      };

  return (
    <Box
      data-testid="travel-calendar-page"
      data-calendar-theme={dark ? "dark" : "light"}
      sx={{
        ...variables,
        ...touchTargetLayout(theme),
        minHeight: "100%",
        bgcolor: "var(--tc-bg)",
        color: "var(--tc-text)",
        ...pagePaddingLayout,
        position: "relative",
        overflow: "hidden",
        transition: ".3s",
        "&:before": {
          content: '""',
          position: "absolute",
          width: 500,
          height: 500,
          borderRadius: "50%",
          background: dark
            ? alpha(theme.colors.primary.main, 0.18)
            : alpha(theme.colors.primary.main, 0.14),
          filter: "blur(90px)",
          top: -260,
          right: -120,
        },
        "& .MuiTypography-root": { color: "var(--tc-text)" },
        "& .MuiButton-root": { color: "var(--tc-accent)" },
        "& .MuiButton-contained": {
          bgcolor: "var(--tc-accent)",
          color: theme.palette.primary.contrastText,
          "&:hover": { bgcolor: theme.colors.primary.dark },
        },
        "& .MuiInputBase-root,& .MuiInputLabel-root,& .MuiIconButton-root,& .MuiCheckbox-root":
          {
            color: "var(--tc-text)",
          },
        "& .MuiOutlinedInput-notchedOutline": {
          borderColor: "var(--tc-border)",
        },
      }}
    >
      <Box
        sx={{
          position: "relative",
          zIndex: 1
        }}>
        <Panel sx={{ p: { xs: 2, md: 3 }, mb: 2.5, borderRadius: "24px" }}>
          <Stack
            direction={{ xs: "column", md: "row" }}
            sx={{
              alignItems: { md: "center" },
              gap: 2
            }}>
            <Stack
              direction="row"
              spacing={1.5}
              sx={{
                alignItems: "center",
                flex: 1
              }}>
              <Box
                sx={{
                  width: 54,
                  height: 54,
                  borderRadius: 3,
                  display: "grid",
                  placeItems: "center",
                  bgcolor: "var(--tc-accent)",
                  color: "primary.contrastText",
                  boxShadow: `0 12px 30px ${alpha(theme.colors.primary.main, 0.28)}`,
                }}
              >
                <CalendarMonthIcon fontSize="large" />
              </Box>
              <Box>
                <Typography component="h1" variant="h4" sx={{
                  fontWeight: 900
                }}>
                  {t("travelCalendar:title")}
                </Typography>
                <Typography sx={{
                  color: "var(--tc-muted)"
                }}>
                {t("travelCalendar:subtitleGeneric", { city: calendar.baseCity })}
                </Typography>
              </Box>
            </Stack>
            <Stack direction="row" spacing={1} sx={{
              flexWrap: "wrap"
            }}>
              <Chip
                label={t("travelCalendar:hero.overnightTrips", {
                  count: calendar.summary.overnightTripCount,
                })}
                sx={{ bgcolor: "var(--tc-accent-soft)", color: "var(--tc-text)" }}
              />
              <Chip
                label={t("travelCalendar:hero.queuedTrips", {
                  count: queued.length,
                })}
                sx={{ bgcolor: "var(--tc-accent-soft)", color: "var(--tc-text)" }}
              />
              <Chip
                label={t("travelCalendar:hero.pendingInvites", {
                  count: pendingInvites,
                })}
                sx={{
                  bgcolor: alpha(theme.colors.warning.main, 0.18),
                  color: "var(--tc-text)",
                }}
              />
            </Stack>
          </Stack>
        </Panel>

        {state.mutating && <LinearProgress sx={{ mb: 1, borderRadius: 2 }} />}

        <Box
          sx={{
            display: "grid",
            gridTemplateColumns: { xs: "minmax(0,1fr)", lg: "360px minmax(0,1fr)" },
            gap: 2.5,
            alignItems: "start",
          }}
        >
          <Stack spacing={2}>
            <Panel>
              <Stack
                direction="row"
                sx={{
                  alignItems: "center",
                  justifyContent: "space-between"
                }}>
                <Box>
                  <Typography component="h3" sx={{
                    fontWeight: 900
                  }}>
                    {t("travelCalendar:wishlist.title")}
                  </Typography>
                  <Typography
                    sx={{
                      fontSize: 12,
                      color: "var(--tc-muted)"
                    }}>
                    {t("travelCalendar:wishlist.subtitle")}
                  </Typography>
                </Box>
                <Chip size="small" label={queued.length} />
              </Stack>
              <Stack
                spacing={1}
                sx={{
                  mt: 1.5,
                  maxHeight: 310,
                  overflow: "auto",
                  pr: 0.5
                }}>
                {queued.map((item, index) => (
                  <Box
                    key={item.id}
                    sx={{
                      p: 1.2,
                      border: "1px solid var(--tc-border)",
                      borderRadius: 2.5,
                      bgcolor: "var(--tc-accent-soft)",
                    }}
                  >
                    <Stack direction="row" spacing={1} sx={{
                      alignItems: "center"
                    }}>
                      <Box sx={{
                        flex: 1
                      }}>
                        <Typography sx={{
                          fontWeight: 800
                        }}>{item.title}</Typography>
                        <Typography
                          sx={{
                            fontSize: 11,
                            color: "var(--tc-muted)"
                          }}>
                          {t("travelCalendar:wishlist.queuePosition", {
                            position: index + 1,
                          })}
                        </Typography>
                      </Box>
                      <Button
                        size="small"
                        disabled={state.mutating}
                        onClick={() => state.autoSchedule(item.id)}
                      >
                        {t("travelCalendar:wishlist.schedule")}
                      </Button>
                    </Stack>
                  </Box>
                ))}
              </Stack>
              <Button
                fullWidth
                startIcon={<AddIcon />}
                sx={{ mt: 1.5 }}
                onClick={() => setTripDialog(true)}
              >
                {t("travelCalendar:wishlist.addPlace")}
              </Button>
            </Panel>

            <Panel>
              <Stack direction="row" sx={{
                justifyContent: "space-between"
              }}>
                <Typography component="h3" sx={{
                  fontWeight: 900
                }}>
                  {t("travelCalendar:budget.title")}
                </Typography>
                <Typography
                  sx={{
                    fontWeight: 900,
                    color: "var(--tc-accent)"
                  }}>
                  {formatMoney(calendar.summary.grandTotalPln, locale)} PLN
                </Typography>
              </Stack>
              <Box
                sx={{
                  display: "flex",
                  height: 8,
                  borderRadius: 5,
                  overflow: "hidden",
                  my: 1.5
                }}>
                <Box
                  sx={{
                    bgcolor: theme.colors.primary.main,

                    width: `${
                      calendar.summary.grandTotalPln
                        ? (calendar.summary.hotelTotalPln /
                            calendar.summary.grandTotalPln) *
                          100
                        : 0
                    }%`
                  }} />
                <Box
                  sx={{
                    bgcolor: theme.colors.warning.main,

                    width: `${
                      calendar.summary.grandTotalPln
                        ? (calendar.summary.transportTotalPln /
                            calendar.summary.grandTotalPln) *
                          100
                        : 0
                    }%`
                  }} />
                <Box
                  sx={{
                    bgcolor: theme.colors.success.main,
                    flex: 1
                  }} />
              </Box>
              <Stack spacing={0.5}>
                <Stack direction="row" sx={{
                  justifyContent: "space-between"
                }}>
                  <Typography sx={{
                    color: "var(--tc-muted)"
                  }}>
                    {t("travelCalendar:budget.hotels")}
                  </Typography>
                  <b>{formatMoney(calendar.summary.hotelTotalPln, locale)} PLN</b>
                </Stack>
                <Stack direction="row" sx={{
                  justifyContent: "space-between"
                }}>
                  <Typography sx={{
                    color: "var(--tc-muted)"
                  }}>
                    {t("travelCalendar:budget.transport")}
                  </Typography>
                  <b>{formatMoney(calendar.summary.transportTotalPln, locale)} PLN</b>
                </Stack>
                <Stack direction="row" sx={{
                  justifyContent: "space-between"
                }}>
                  <Typography sx={{
                    color: "var(--tc-muted)"
                  }}>
                    {t("travelCalendar:budget.other")}
                  </Typography>
                  <b>{formatMoney(calendar.summary.otherTotalPln, locale)} PLN</b>
                </Stack>
              </Stack>
              <Button
                size="small"
                onClick={() => setBudgetOpen(!budgetOpen)}
                sx={{ mt: 1 }}
              >
                {budgetOpen
                  ? t("travelCalendar:budget.hideDetails")
                  : t("travelCalendar:budget.showDetails")}
              </Button>
              <Collapse in={budgetOpen}>
                <Divider sx={{ my: 1, borderColor: "var(--tc-border)" }} />
                {calendar.summary.details.map((item) => (
                  <Stack
                    key={item.eventId}
                    direction="row"
                    sx={{
                      justifyContent: "space-between",
                      py: 0.5
                    }}>
                    <Typography
                      noWrap
                      sx={{
                        fontSize: 12,
                        maxWidth: "70%"
                      }}>
                      {item.date} · {item.title}
                    </Typography>
                    <Typography
                      sx={{
                        fontSize: 12,
                        fontWeight: 800
                      }}>
                      {formatMoney(item.totalPln, locale)} PLN
                    </Typography>
                  </Stack>
                ))}
              </Collapse>
            </Panel>

            <Panel>
              <Typography component="h3" sx={{
                fontWeight: 900
              }}>
                {t("travelCalendar:packing.title")}
              </Typography>
              <Stack spacing={0.5} sx={{
                my: 1
              }}>
                {calendar.packingItems.map((item) => (
                  <Stack key={item.id} direction="row" spacing={0.5} sx={{
                    alignItems: "center"
                  }}>
                    <LockedCheckbox
                      checked={item.isChecked}
                      onChange={(e) =>
                        state.updatePacking(item.id, {
                          isChecked: e.target.checked,
                        })
                      }
                    />
                    <Typography
                      sx={{
                        flex: 1,
                        textDecoration: item.isChecked ? "line-through" : "none",
                        opacity: item.isChecked ? 0.55 : 1
                      }}>
                      {item.text}
                    </Typography>
                    <LockedIconButton
                      size="small"
                      aria-label={t("travelCalendar:packing.removeItem")}
                      onClick={() => state.removePacking(item.id)}
                    >
                      <DeleteOutlineIcon fontSize="small" />
                    </LockedIconButton>
                  </Stack>
                ))}
              </Stack>
              <Stack direction="row" spacing={0.5}>
                <TextField
                  size="small"
                  fullWidth
                  placeholder={t("travelCalendar:packing.placeholder")}
                  value={packing}
                  onChange={(e) => setPacking(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && packing.trim()) {
                      state.addPacking(packing);
                      setPacking("");
                    }
                  }}
                />
                <LockedIconButton
                  aria-label={t("travelCalendar:packing.addItem")}
                  onClick={() => {
                    if (packing.trim()) {
                      state.addPacking(packing);
                      setPacking("");
                    }
                  }}
                >
                  <AddIcon />
                </LockedIconButton>
              </Stack>
            </Panel>

            <Panel>
              <InvitationPanel
                events={calendar.events}
                onOpen={state.openEvent}
                onRespond={state.updateMyParticipation}
                onRemoveParticipant={state.removeParticipant}
                busy={state.mutating}
              />
            </Panel>
          </Stack>

          <Stack spacing={2}>
            <Panel>
              <Stack
                direction={{ xs: "column", sm: "row" }}
                sx={{
                  alignItems: { sm: "center" },
                  gap: 1
                }}>
                <Typography
                  component="h3"
                  sx={{
                    fontWeight: 900,
                    mr: "auto"
                  }}>
                  {t("travelCalendar:legend.title")}
                </Typography>
                {eventTypes.map((type) => (
                  <Stack
                    key={type.type}
                    direction="row"
                    spacing={0.7}
                    sx={{
                      alignItems: "center"
                    }}
                  >
                    <Box
                      sx={{
                        width: 9,
                        height: 9,
                        borderRadius: "50%",
                        bgcolor: type.color,
                      }}
                    />
                    <Box>
                      <Typography
                        sx={{
                          fontSize: 11,
                          fontWeight: 800
                        }}>
                        {type.icon} {type.title}
                      </Typography>
                      <Typography
                        sx={{
                          fontSize: 9,
                          color: "var(--tc-muted)"
                        }}>
                        {type.note}
                      </Typography>
                    </Box>
                  </Stack>
                ))}
              </Stack>
            </Panel>
            <Box
              sx={{
                display: "grid",
                gridTemplateColumns:
                  "repeat(auto-fit,minmax(min(340px,100%),1fr))",
                gap: 2,
              }}
            >
              <Stack
                direction="row"
                sx={{
                  alignItems: "center",
                  justifyContent: "space-between",
                  gridColumn: "1 / -1"
                }}>
                <Stack direction="row" spacing={0.5}>
                  <IconButton aria-label={t("travelCalendar:navigation.previousPage")} onClick={() => moveMonths(-1, visibleMonthCount)}>
                    <KeyboardDoubleArrowLeftIcon />
                  </IconButton>
                  <IconButton aria-label={t("travelCalendar:navigation.previous")} onClick={() => moveMonths(-1)}>
                    <NavigateBeforeIcon />
                  </IconButton>
                </Stack>
                <Typography
                  sx={{
                    fontWeight: 800,
                    textTransform: "capitalize"
                  }}>
                  {new Intl.DateTimeFormat(locale, { month: "long", year: "numeric" }).format(new Date(firstMonth.year, firstMonth.month, 1))}
                </Typography>
                <Stack direction="row" spacing={0.5}>
                  <IconButton aria-label={t("travelCalendar:navigation.next")} onClick={() => moveMonths(1)}>
                    <NavigateNextIcon />
                  </IconButton>
                  <IconButton aria-label={t("travelCalendar:navigation.nextPage")} onClick={() => moveMonths(1, visibleMonthCount)}>
                    <KeyboardDoubleArrowRightIcon />
                  </IconButton>
                </Stack>
              </Stack>
              {visibleMonths.map((month) => (
                <MonthGrid
                  key={`${month.year}-${month.month}`}
                  year={month.year}
                  month={month.month}
                  events={scheduled}
                  holidays={calendar.holidays}
                  onDate={state.createDraft}
                  onEvent={state.openEvent}
                />
              ))}
            </Box>
            <Typography
              sx={{
                textAlign: "center",
                color: "var(--tc-muted)",
                fontSize: 12
              }}>
              {t("travelCalendar:hint")}
            </Typography>
          </Stack>
        </Box>
      </Box>
      <FormDialog
        open={tripDialog}
        title={t("travelCalendar:addPlaceDialog.title")}
        submitLabel={t("travelCalendar:addPlaceDialog.add")}
        cancelLabel={t("travelCalendar:addPlaceDialog.cancel")}
        submitDisabled={!tripTitle.trim()}
        onClose={() => setTripDialog(false)}
        onSubmit={async () => {
          const result = await state.addTrip(tripTitle);
          if (result) {
            setTripDialog(false);
            setTripTitle("");
          }
        }}
      >
        <TextField
          autoFocus
          fullWidth
          label={t("travelCalendar:addPlaceDialog.label")}
          value={tripTitle}
          onChange={(e) => setTripTitle(e.target.value)}
          sx={{ mt: 1 }}
        />
      </FormDialog>
      <EventDrawer
        event={state.activeEvent}
        calendar={calendar}
        open={!!state.activeEvent}
        busy={state.mutating}
        isDraft={!!state.draftEvent}
        onClose={state.closeActiveEvent}
        onSave={(request) => state.draftEvent ? state.saveDraft(request) : state.saveEvent(state.activeEvent!.id, request)}
        onRemove={() => state.removeEvent(state.activeEvent!.id)}
        onAddPoint={(text) => state.addPoint(state.activeEvent!.id, text)}
        onUpdatePoint={(id, patch) =>
          state.updatePoint(state.activeEvent!.id, id, patch)
        }
        onRemovePoint={(id) => state.removePoint(state.activeEvent!.id, id)}
        onSearchUsers={state.searchUsers}
        onAddParticipant={(userId, displayName, avatarUrl) =>
          state.addParticipant(
            state.activeEvent!.id,
            userId,
            displayName,
            avatarUrl
          )
        }
        onRemoveParticipant={(participantUserId) =>
          state.removeParticipant(state.activeEvent!.id, participantUserId)
        }
        onRespond={(status) =>
          state.updateMyParticipation(state.activeEvent!.id, status)
        }
        onOpenPlanner={() => navigate(`/travel-calendar/${state.activeEvent!.id}/planner`, { state: { eventTitle: state.activeEvent!.title } })}
      />
    </Box>
  );
}
