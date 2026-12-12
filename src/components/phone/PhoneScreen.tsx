import { Cctv, ChartColumn, Cpu, House, LayoutGrid, Palette, Users, type LucideIcon } from "lucide-react";
import { createElement, useEffect, useState } from "react";
import { NavLink, Route, Routes, useLocation } from "react-router-dom";
import clsx from "clsx";
import {
  CURATED_CAMERAS,
  CURATED_ROOMS,
  CURATED_WEATHER_ENTITY,
  HOUSEHOLD_NAME,
} from "../../config/curatedHome";
import { CURATED_COMPUTERS } from "../../config/computers";
import { useHa } from "../../ha/HaProvider";
import { resolveCuratedCamera } from "../../lib/entityHelpers";
import { greetingFor } from "../../lib/greeting";
import { useNow } from "../../lib/useNow";
import { isNightFor } from "../../lib/weatherTheme";
import { CameraCard } from "../cards/CameraCard";
import { ActivityFeed } from "../home/ActivityFeed";
import { ComputerCard } from "../devices/ComputerCard";
import { NotificationsCard } from "../devices/NotificationsCard";
import { InsightsColumn } from "../insights/InsightsPage";
import { QuickActionLink } from "./QuickActionLink";
import { ThermostatAwayLink } from "./ThermostatAwayLink";
import { AlarmLink } from "./AlarmLink";
import { YouTubeCard } from "../devices/YouTubeCard";
import { GrillCard } from "../home/GrillCard";
import { PrinterCard } from "../home/PrinterCard";
import { PRINTERS } from "../../config/printer";
import { RoomCard } from "../home/RoomCard";
import { StatusBar } from "../home/StatusBar";
import { SprinklersCard } from "../home/SprinklersCard";
import { TvCard } from "../home/TvCard";
import { VacuumCard } from "../home/VacuumCard";
import { weatherIcon, weatherLabel } from "../home/statusIcons";
import { useWeatherForecast } from "../home/useWeatherForecast";
import { WeatherBackground } from "../home/WeatherBackground";
import { WhoIsHome } from "../home/WhoIsHome";
import { VisitorsPanel } from "../visitors/VisitorsPanel";
import { CardLayout, EditLayoutButton } from "../layout/CardLayout";
import { setEditingLayout } from "../../lib/layout";
import { PhoneThemePicker } from "./PhoneThemePicker";
import { phoneThemeVars, usePhoneTheme } from "./phoneThemes";

/** How often the phone's camera stills refresh (live stream on tap). */
const CAMERA_SNAPSHOT_MS = 10_000;

function WeatherGlyph({ condition, size }: { condition: string | undefined; size: number }) {
  // createElement rather than <Icon />: the icon is looked up per render.
  return createElement(weatherIcon(condition), { size, strokeWidth: 1.5 });
}

function round(v: number | undefined) {
  return v === undefined ? "—" : `${Math.round(v)}°`;
}

/** Compact version of the tablet's HomeHero: greeting, then current
 * weather and the next few hours on one swipeable row. */
function PhoneHeader({ onThemes }: { onThemes: () => void }) {
  const { entities } = useHa();
  const now = useNow(60_000);
  const weather = entities[CURATED_WEATHER_ENTITY];
  const hourly = useWeatherForecast(CURATED_WEATHER_ENTITY, "hourly");
  const daily = useWeatherForecast(CURATED_WEATHER_ENTITY, "daily");
  const temp = weather?.attributes.temperature as number | undefined;
  const today = daily?.[0];
  const nextHours = (hourly ?? [])
    .filter((f) => new Date(f.datetime).getTime() > now.getTime())
    .slice(0, 6);

  return (
    <header className="rise hero-shadow mb-5 text-white">
      <div className="flex items-start gap-3">
        <div className="pt-1 text-[13px] font-medium opacity-85">
          {now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
        </div>
        <button
          onClick={onThemes}
          aria-label="Theme"
          title="Theme"
          className="glass ml-auto flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-text active:scale-95 [text-shadow:none]"
        >
          <Palette size={17} />
        </button>
      </div>
      <h1 className="pt-h1 mt-0.5 text-[26px] font-semibold leading-tight tracking-[-0.5px]">
        {greetingFor(now.getHours())},<br />
        {HOUSEHOLD_NAME}
      </h1>

      <div className="mt-3">
        <WhoIsHome size={36} />
      </div>

      {weather && (
        <div className="mt-4 flex items-center gap-3">
          <WeatherGlyph condition={weather.state} size={40} />
          <div className="text-[48px] font-light leading-none tracking-[-2px]">
            {temp === undefined ? "—" : Math.round(temp)}°
          </div>
          <div className="text-[13px] leading-snug opacity-90">
            <div className="text-[15px] font-semibold">{weatherLabel(weather.state)}</div>
            {today && (
              <div>
                H {round(today.temperature)} · L {round(today.templow)}
              </div>
            )}
          </div>
        </div>
      )}

      {nextHours.length > 0 && (
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none] [text-shadow:none]">
          {nextHours.map((f) => (
            <div
              key={f.datetime}
              className="pt-chip flex w-[60px] shrink-0 flex-col items-center gap-1.5 rounded-2xl border border-white/25 bg-white/15 py-2.5 text-xs backdrop-blur-md"
            >
              {new Date(f.datetime).toLocaleTimeString(undefined, { hour: "numeric" })}
              <WeatherGlyph condition={f.condition} size={20} />
              <b className="text-sm font-semibold">{round(f.temperature)}</b>
            </div>
          ))}
        </div>
      )}
    </header>
  );
}

function PageTitle({ children, editable = true }: { children: React.ReactNode; editable?: boolean }) {
  return (
    <div className="mb-4 flex items-center justify-between gap-3">
      <h1 className="pt-h1 rise hero-shadow text-[28px] font-semibold tracking-[-0.5px] text-white">{children}</h1>
      {editable && <EditLayoutButton />}
    </div>
  );
}

function RoomsTab() {
  return (
    <>
      <PageTitle>Rooms</PageTitle>
      <CardLayout
        layoutKey="phone.rooms"
        className="flex flex-col gap-3"
        items={[
          ...CURATED_ROOMS.map((room, i) => ({
            id: `room.${room.key}`,
            label: room.name,
            node: <RoomCard room={room} index={i} />,
          })),
          { id: "tv", label: "TV", node: <TvCard index={CURATED_ROOMS.length} /> },
          { id: "vacuum", label: "Vacuum", node: <VacuumCard index={CURATED_ROOMS.length + 1} /> },
          { id: "sprinklers", label: "Sprinklers", node: <SprinklersCard index={CURATED_ROOMS.length + 2} /> },
        ]}
      />
    </>
  );
}

function CamerasTab() {
  const { entitiesWithArea } = useHa();
  return (
    <>
      <PageTitle>Cameras</PageTitle>
      <CardLayout
        layoutKey="phone.cameras"
        className="flex flex-col gap-3"
        items={[
          ...CURATED_CAMERAS.map((cam, i) => ({
            id: cam.entityId,
            label: cam.label,
            node: (
              <div className="rise" style={{ animationDelay: `${100 + i * 50}ms` }}>
                <CameraCard
                  ent={resolveCuratedCamera(entitiesWithArea, cam)}
                  bare
                  snapshotEveryMs={CAMERA_SNAPSHOT_MS}
                />
              </div>
            ),
          })),
          {
            id: "activity",
            label: "Activity",
            node: (
              <div className="rise mt-3" style={{ animationDelay: `${100 + CURATED_CAMERAS.length * 50}ms` }}>
                <h2 className="hero-shadow mb-2 text-[11px] font-semibold uppercase tracking-[0.08em] text-white/85">Activity</h2>
                <ActivityFeed />
              </div>
            ),
          },
        ]}
      />
      <p className="hero-shadow mt-3 text-center text-xs text-white/75">
        Stills refresh every {CAMERA_SNAPSHOT_MS / 1000}s · tap a camera for live video
      </p>
    </>
  );
}

function DevicesTab() {
  return (
    <>
      <PageTitle>Devices</PageTitle>
      <CardLayout
        layoutKey="phone.devices"
        className="flex flex-col gap-3"
        items={[
          { id: "grill", label: "Grill", node: <GrillCard /> },
          ...PRINTERS.map((pr, i) => ({
            id: i === 0 ? "printer" : `printer.${pr.name}`,
            label: PRINTERS.length > 1 ? pr.name : "3D printer",
            node: <PrinterCard printer={pr} />,
          })),
          { id: "youtube", label: "YouTube", node: <YouTubeCard /> },
          ...CURATED_COMPUTERS.map((c, i) => ({
            id: `computer.${c.key}`,
            label: c.name,
            node: <ComputerCard computer={c} index={i + 1} />,
          })),
          { id: "notifications", label: "Notifications", node: <NotificationsCard index={CURATED_COMPUTERS.length + 1} /> },
        ]}
      />
    </>
  );
}

function VisitorsTab() {
  return (
    <>
      <PageTitle>Visitors</PageTitle>
      <VisitorsPanel />
    </>
  );
}

function InsightsTab() {
  return (
    <>
      <PageTitle>Insights</PageTitle>
      <InsightsColumn />
    </>
  );
}

const TABS: { to: string; label: string; icon: LucideIcon; end?: boolean }[] = [
  { to: "/phone", label: "Home", icon: House, end: true },
  { to: "/phone/rooms", label: "Rooms", icon: LayoutGrid },
  { to: "/phone/cameras", label: "Cameras", icon: Cctv },
  { to: "/phone/devices", label: "Devices", icon: Cpu },
  { to: "/phone/visitors", label: "Visitors", icon: Users },
  { to: "/phone/insights", label: "Insights", icon: ChartColumn },
];

function TabBar() {
  return (
    <nav className="pointer-events-none fixed inset-x-0 bottom-0 z-40 flex justify-center px-4 pb-[max(1rem,env(safe-area-inset-bottom))]">
      <div className="glass pt-tabbar pointer-events-auto flex w-full max-w-sm gap-1 rounded-full p-1.5">
        {TABS.map((tab) => (
          <NavLink
            key={tab.to}
            to={tab.to}
            end={tab.end}
            onClick={() => navigator.vibrate?.(8)}
            className={({ isActive }) =>
              clsx(
                "pt-tab flex flex-1 flex-col items-center gap-0.5 rounded-full py-2 text-[11px] font-semibold transition-colors",
                isActive ? "active bg-[var(--chip-off)] text-text" : "text-text-dim",
              )
            }
          >
            <tab.icon size={21} />
            {tab.label}
          </NavLink>
        ))}
      </div>
    </nav>
  );
}

/**
 * The phone layout at /phone — installed as a PWA (see public/manifest
 * .webmanifest, whose start_url points here). Same data, tiles, room cards
 * and night mode as the wall tablet's HomeScreen, rearranged into one
 * column with a bottom tab bar for one-handed use.
 */
export function PhoneScreen() {
  const { entities } = useHa();
  const { pathname } = useLocation();
  const weather = entities[CURATED_WEATHER_ENTITY];
  const isNight = isNightFor(entities["sun.sun"]?.state);
  const { theme, setTheme } = usePhoneTheme();
  const [picking, setPicking] = useState(false);
  // Weather is the original look: photo backdrop, day/night glass. Any
  // other theme brings its own backdrop and colors (themes-phone.css).
  const themed = theme.palette !== undefined;

  // Rearranging is per tab: leaving the tab ends it.
  useEffect(() => {
    setEditingLayout(false);
  }, [pathname]);

  return (
    <div
      className={clsx("relative h-full", themed ? "pt" : isNight && "home-night")}
      data-pt-theme={themed ? theme.id : undefined}
      style={phoneThemeVars(theme)}
      data-sheet-root
    >
      {themed ? <div className="pt-fx pt-fx--screen" /> : <WeatherBackground condition={weather?.state} isNight={isNight} />}

      {/* Keyed by path so switching tabs starts at the top and replays the
          entrance animation. No z-index on purpose: that would trap the
          tiles' pop-ups (z-50) below the tab bar (z-40). It still paints
          over the weather photo, which comes first at z-index 0. */}
      <div
        key={pathname}
        className="relative h-full overflow-y-auto px-4 pb-32 pt-[calc(env(safe-area-inset-top)+1.5rem)]"
      >
        <Routes>
          <Route
            index
            element={
              <>
                <PhoneHeader onThemes={() => setPicking(true)} />
                <StatusBar variant="phone" />
                <div className="mt-4 flex justify-center">
                  <EditLayoutButton />
                </div>
              </>
            }
          />
          <Route path="rooms" element={<RoomsTab />} />
          <Route path="cameras" element={<CamerasTab />} />
          <Route path="devices" element={<DevicesTab />} />
          <Route path="visitors" element={<VisitorsTab />} />
          <Route path="insights" element={<InsightsTab />} />
        </Routes>
      </div>

      <TabBar />
      <QuickActionLink />
      <ThermostatAwayLink />
      <AlarmLink />
      {picking && (
        <PhoneThemePicker
          current={theme.id}
          onPick={(id) => {
            setTheme(id);
            setPicking(false);
          }}
          onClose={() => setPicking(false)}
        />
      )}
    </div>
  );
}
