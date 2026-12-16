/**
 * Bambu Lab printers, via the ha-bambulab integration (local MQTT). Every
 * entity id comes from the printer's prefix, so another printer is one more
 * line in PRINTERS. Entities a model doesn't have (chamber temperature, door,
 * tool changer on the P1S) simply don't exist in HA and the card hides them.
 */

/** One AMS unit: `key` is the entity infix (ams_1, ams_3p), plus where its humidity and temperature live. */
export type AmsSpec = { name: string; key: string; slots: number; humidity?: string; temp?: string };

/** The original 4-slot AMS, numbered ams_1, ams_2, ... */
export const amsUnits = (n: number): AmsSpec[] =>
  Array.from({ length: n }, (_, i) => ({ name: n > 1 ? `AMS ${i + 1}` : "AMS", key: `ams_${i + 1}`, slots: 4 }));

export function bambuPrinter(
  name: string,
  prefix: string,
  { ams = amsUnits(1), tools = 0 }: { ams?: AmsSpec[]; /** Hotend rack slots (tool changer); 0 for none. */ tools?: number } = {},
) {
  const p = (domain: string, key: string) => `${domain}.${prefix}_${key}`;
  return {
    name,
    online: p("binary_sensor", "online"),
    status: p("sensor", "print_status"),
    stage: p("sensor", "current_stage"),
    progress: p("sensor", "print_progress"),
    remaining: p("sensor", "remaining_time"),
    elapsed: p("sensor", "print_elapsed_time"),
    end: p("sensor", "end_time"),
    layer: p("sensor", "current_layer"),
    layers: p("sensor", "total_layer_count"),
    task: p("sensor", "task_name"),
    weight: p("sensor", "print_weight"),
    length: p("sensor", "print_length"),
    plate: p("sensor", "print_bed_type"),
    objects: p("sensor", "printable_objects"),
    skipped: p("sensor", "skipped_objects"),
    speed: p("sensor", "speed_profile"),
    nozzle: p("sensor", "nozzle_temperature"),
    nozzleTarget: p("sensor", "nozzle_target_temperature"),
    bed: p("sensor", "bed_temperature"),
    bedTarget: p("sensor", "bed_target_temperature"),
    chamber: p("sensor", "chamber_temperature"),
    door: p("binary_sensor", "door"),
    printError: p("binary_sensor", "print_error"),
    hms: p("binary_sensor", "hms_errors"),
    light: p("light", "chamber_light"),
    camera: p("camera", "camera"),
    cover: p("image", "cover_image"),
    activeTray: p("sensor", "active_tray"),
    ams: ams.map((u) => ({
      name: u.name,
      humidity: p("sensor", u.humidity ?? `${u.key}_humidity`),
      temp: p("sensor", u.temp ?? `${u.key}_temperature`),
      trays: Array.from({ length: u.slots }, (_, t) => p("sensor", `${u.key}_tray_${t + 1}`)),
    })),
    external: p("sensor", "externalspool_external_spool"),
    tools: Array.from({ length: tools }, (_, i) => ({
      state: p("sensor", `hotendrack_printtool_${i + 1}`),
      temp: p("sensor", `hotendrack_printtool_${i + 1}_temperature`),
    })),
  };
}

export type PrinterConfig = ReturnType<typeof bambuPrinter>;

export const PRINTERS: PrinterConfig[] = [
  bambuPrinter("Webb", "p1s_01p00c531401506"),
  bambuPrinter("Grace", "p3c_33189a01a6a0714933", {
    ams: [{ name: "AMS 3P", key: "ams_3p", slots: 7, humidity: "ams_3p_zone_1_humidity", temp: "ams_3p_zone_1_temperature" }],
    tools: 7,
  }),
];
