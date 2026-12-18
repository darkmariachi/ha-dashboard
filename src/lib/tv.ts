import type { HassEntities } from "home-assistant-js-websocket";
import type { CuratedTv } from "../config/curatedHome";

type CallService = (domain: string, service: string, data?: Record<string, unknown>, target?: { entity_id: string }) => Promise<void>;

/** Key names androidtv_remote's remote.send_command understands. */
export type TvKey =
  | "DPAD_UP"
  | "DPAD_DOWN"
  | "DPAD_LEFT"
  | "DPAD_RIGHT"
  | "DPAD_CENTER"
  | "BACK"
  | "HOME"
  | "VOLUME_UP"
  | "VOLUME_DOWN"
  | "VOLUME_MUTE"
  | "MEDIA_PLAY_PAUSE"
  | "MEDIA_REWIND"
  | "MEDIA_FAST_FORWARD";

/** media_player services that stand in for a key when the remote entity
 * is missing or unreachable. Keys without one (D-pad, back, home) need
 * the remote. */
const PLAYER_FALLBACK: Partial<Record<TvKey, [string, Record<string, unknown>?]>> = {
  VOLUME_UP: ["volume_up"],
  VOLUME_DOWN: ["volume_down"],
  MEDIA_PLAY_PAUSE: ["media_play_pause"],
};

const OFF_STATES = ["off", "unavailable", "standby", "unknown"];

/**
 * State and controls for one TV. Everything goes through the device the
 * TV is driven by (its Shield, or the TV itself for the living room):
 * the remote entity sends keys and launches apps, and power reaches the
 * panel over HDMI-CEC. If the remote entity is gone, power, volume and
 * play/pause fall back to the media player.
 */
export function tvState(tv: CuratedTv, entities: HassEntities, callService: CallService) {
  const remote = entities[tv.remote];
  const player = entities[tv.player];
  const remoteOk = !!remote && remote.state !== "unavailable";
  const playerOk = !!player && player.state !== "unavailable";
  const on = remote?.state === "on" || (!!player && !OFF_STATES.includes(player.state));
  const available = remoteOk || playerOk;
  const app = (player?.attributes.app_name as string | undefined) ?? (remote?.attributes.current_activity as string | undefined);
  const title = player?.attributes.media_title as string | undefined;
  const playing = player?.state === "playing";
  const quiet = () => {};

  function key(command: TvKey, hold = false) {
    const fallback = PLAYER_FALLBACK[command];
    if (!remoteOk && playerOk && fallback) {
      callService("media_player", fallback[0], fallback[1] ?? {}, { entity_id: tv.player }).catch(quiet);
      return;
    }
    callService("remote", "send_command", hold ? { command, hold_secs: 0.6 } : { command }, { entity_id: tv.remote }).catch(quiet);
  }
  function power() {
    const service = on ? "turn_off" : "turn_on";
    if (remoteOk) callService("remote", service, {}, { entity_id: tv.remote }).catch(quiet);
    else callService("media_player", service, {}, { entity_id: tv.player }).catch(quiet);
  }
  function launch(activity: string) {
    callService("remote", "turn_on", { activity }, { entity_id: tv.remote }).catch(quiet);
  }
  return { on, available, remoteOk, app, title, playing, key, power, launch };
}

/** The TVs HA knows about, by either of their entities. */
export function presentTvs(tvs: CuratedTv[], entities: HassEntities): CuratedTv[] {
  return tvs.filter((t) => entities[t.remote] || entities[t.player]);
}
