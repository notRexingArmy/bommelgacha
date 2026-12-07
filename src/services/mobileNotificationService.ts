import {
  cancel,
  createChannel,
  Importance,
  isPermissionGranted,
  requestPermission,
  Schedule,
  sendNotification,
  Visibility,
} from "@tauri-apps/plugin-notification";
import { isTauriMobile, isTauriRuntime } from "@/utils/platform";

const PACKS_FULL_NOTIFICATION_ID = 41001;
const MOBILE_CHANNEL_ID = "bommel-alerts";

let channelReady = false;
let fallbackTimerId: number | null = null;
let packsFullSeq = 0;
let packsFullChain: Promise<void> = Promise.resolve();

function enqueuePacksFullOp(op: () => Promise<void>): Promise<void> {
  packsFullChain = packsFullChain.then(op, op);
  return packsFullChain;
}

async function ensureAndroidChannel(): Promise<void> {
  if (channelReady || !isTauriMobile()) return;
  try {
    await createChannel({
      id: MOBILE_CHANNEL_ID,
      name: "Bommel Gacha Alerts",
      description: "Packs ready, live events, and rare pull notifications",
      importance: Importance.High,
      visibility: Visibility.Public,
      vibration: true,
    });
    channelReady = true;
  } catch {
  }
}

async function clearPendingPacksFullNative(): Promise<void> {
  if (fallbackTimerId !== null) {
    window.clearTimeout(fallbackTimerId);
    fallbackTimerId = null;
  }
  if (isTauriRuntime()) {
    try {
      await cancel([PACKS_FULL_NOTIFICATION_ID]);
    } catch {
    }
  }
}

export const mobileNotificationService = {
  async ensurePermission(): Promise<boolean> {
    if (typeof window === "undefined") return false;
    if (isTauriRuntime()) {
      try {
        let granted = await isPermissionGranted();
        if (!granted) {
          const result = await requestPermission();
          granted = result === "granted";
        }
        if (granted) {
          await ensureAndroidChannel();
        }
        return granted;
      } catch {
        return false;
      }
    }
    if ("Notification" in window) {
      if (Notification.permission === "granted") return true;
      if (Notification.permission === "denied") return false;
      try {
        const res = await Notification.requestPermission();
        return res === "granted";
      } catch {
        return false;
      }
    }
    return false;
  },

  async sendMobileNotification(opts: { id?: number; title: string; body: string }): Promise<void> {
    const granted = await this.ensurePermission();
    if (!granted) return;

    if (isTauriRuntime()) {
      try {
        sendNotification({
          id: opts.id,
          channelId: isTauriMobile() ? MOBILE_CHANNEL_ID : undefined,
          title: opts.title,
          body: opts.body,
          autoCancel: true,
        });
        return;
      } catch {
      }
    }

    if (typeof Notification !== "undefined" && Notification.permission === "granted") {
      try {
        new Notification(opts.title, { body: opts.body });
      } catch {
      }
    }
  },

  async schedulePacksFullNotification(
    fullAt: Date,
    packCap: number,
    language: "en" | "de",
  ): Promise<void> {
    const seq = ++packsFullSeq;
    return enqueuePacksFullOp(async () => {
      await clearPendingPacksFullNative();
      if (seq !== packsFullSeq) return;
      if (fullAt.getTime() - Date.now() < 15_000) return;

      const granted = await this.ensurePermission();
      if (!granted || seq !== packsFullSeq) return;

      const title = language === "de" ? "Bommel Gacha — Packs voll!" : "Bommel Gacha — Packs Full!";
      const body =
        language === "de"
          ? `Alle ${packCap}/${packCap} kostenlosen Packs sind wieder bereit zum Öffnen!`
          : `All ${packCap}/${packCap} free packs are full and ready to open!`;

      if (isTauriMobile()) {
        try {
          sendNotification({
            id: PACKS_FULL_NOTIFICATION_ID,
            channelId: MOBILE_CHANNEL_ID,
            title,
            body,
            autoCancel: true,
            schedule: Schedule.at(fullAt, false, true),
          });
          return;
        } catch {
        }
      }

      const delayMs = Math.min(2_147_000_000, Math.max(15_000, fullAt.getTime() - Date.now()));
      fallbackTimerId = window.setTimeout(() => {
        fallbackTimerId = null;
        if (seq !== packsFullSeq) return;
        void this.sendMobileNotification({ id: PACKS_FULL_NOTIFICATION_ID, title, body });
      }, delayMs);
    });
  },

  async cancelPacksFullNotification(): Promise<void> {
    packsFullSeq += 1;
    return enqueuePacksFullOp(async () => {
      await clearPendingPacksFullNative();
    });
  },
};
