/**
 * Bambu Lab printers, via the ha-bambulab integration (local MQTT). Every
 * entity id comes from the printer's prefix, so another printer is one more
 * line in PRINTERS.
 */
export function bambuPrinter(name: string, prefix: string, amsUnits = 1) {
  const p = (domain: string, key: string) => `${domain}.${prefix}_${key}`;
  return {
    name,
    online: p("binary_sensor", "online"),
    status: p("sensor", "print_status"),
    stage: p("sensor", "current_stage"),
    progress: p("sensor", "print_progress"),
    remaining: p("sensor", "remaining_time"),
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
    printError: p("binary_sensor", "print_error"),
    hms: p("binary_sensor", "hms_errors"),
    light: p("light", "chamber_light"),
    camera: p("camera", "camera"),
    cover: p("image", "cover_image"),
    activeTray: p("sensor", "active_tray"),
    ams: Array.from({ length: amsUnits }, (_, i) => ({
      name: amsUnits > 1 ? `AMS ${i + 1}` : "AMS",
      humidity: p("sensor", `ams_${i + 1}_humidity`),
      temp: p("sensor", `ams_${i + 1}_temperature`),
      trays: [1, 2, 3, 4].map((t) => p("sensor", `ams_${i + 1}_tray_${t}`)),
    })),
    external: p("sensor", "externalspool_external_spool"),
  };
}

export type PrinterConfig = ReturnType<typeof bambuPrinter>;

export const PRINTERS: PrinterConfig[] = [bambuPrinter("P1S", "p1s_01p00c531401506")];
