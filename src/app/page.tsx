"use client";



import { Capacitor, registerPlugin } from "@capacitor/core";

import { App } from "@capacitor/app";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

import {

  siFacebook,

  siGooglemessages,

  siInstagram,

  siMessenger,

  siTiktok,

  siWhatsapp,

  siX,

  type SimpleIcon,

} from "simple-icons";



type SourceApp =

  | "WhatsApp"

  | "Instagram"

  | "Facebook"

  | "TikTok"

  | "X / Twitter"

  | "SMS"

  | "Diger";



type CaptureMethod = "manual" | "paste" | "share" | "notification";

type MessageStatus = "new" | "follow_up" | "replied" | "closed";

type CommandState = "now" | "action" | "waiting" | "later" | "fyi";

type InboxView = "inbox" | "important" | "pinned" | "snoozed" | "archived";

type DigestMode = "smart" | "hourly" | "off";

type InterruptBudget = "tight" | "normal" | "open";

type Priority = "low" | "medium" | "high";

type PermissionExperimentVariant = "direct" | "primed";



type InboxMessage = {

  id: string;

  sourceApp: SourceApp;

  sourcePackage?: string;

  notificationKey?: string;

  senderName: string;

  messageText: string;

  receivedAt: string;

  captureMethod: CaptureMethod;

  status: MessageStatus;

  commandState?: CommandState;

  priority: Priority;

  assignee: string;

  notes: string;

  nextAction: string;

  followUpDate: string;

  tags: string[];

  auditTrail: string[];

  customerId?: string;

  isPinned: boolean;

  snoozedUntil?: string;

  archivedAt?: string;

};

type ActiveTab = "messages" | "stats" | "channels" | "contacts" | "automation" | "settings";
type YumChannelFilter = "all" | "whatsapp" | "instagram" | "facebook";

type Conversation = {
  id: string;
  sourceApp: SourceApp;
  sourcePackage?: string;
  senderName: string;
  customerId?: string;
  messages: InboxMessage[];
  latestMessage: InboxMessage;
  unreadCount: number;
};

type ChannelUndoState = {
  channels: ChannelSetting[];
  label: string;
} | null;



type NativeCapturedMessage = {

  id: string;

  sourceApp: SourceApp | string;

  sourcePackage?: string;

  notificationKey?: string;

  senderName: string;

  messageText: string;

  receivedAt: string;

  captureMethod: CaptureMethod | string;

};



type ChannelSetting = {

  label: string;

  sourceApp: SourceApp;

  packageName: string;

  installed: boolean;

  enabled: boolean;

  iconBase64?: string;

  accentColor?: string;

};



type NativeInboxPlugin = {

  readCapturedMessages: () => Promise<{ messages: NativeCapturedMessage[] }>;

  clearCapturedMessages: () => Promise<void>;

  isNotificationAccessEnabled?: () => Promise<{ enabled: boolean }>;

  openNotificationAccessSettings?: () => Promise<void>;

  readChannelSettings?: () => Promise<{ channels: NativeChannelSetting[] }>;

  scanInstalledChannels?: () => Promise<{ channels: NativeChannelSetting[] }>;

  saveEnabledChannels?: (options: { packages: string[] }) => Promise<{

    channels: NativeChannelSetting[];

  }>;

  requestNotificationListenerRebind?: () => Promise<void>;

  openOriginalNotification?: (options: {
    notificationKey?: string;
    sourcePackage: string;
    senderName: string;
    messageText: string;
  }) => Promise<{ opened: boolean; exact: boolean; reason: string }>;

};



type BillingPlanId = "monthly" | "quarterly" | "semiannual" | "yearly";



type BillingPlan = {

  id: BillingPlanId;

  productId: string;

  label: string;

  price: string;

  saving: string;

  billingPeriod?: string;

  available?: boolean;

};



type BillingStatus = {

  active: boolean;

  available?: boolean;

  productId?: string;

  plans?: BillingPlan[];

  message?: string;

};



type NativeBillingPlugin = {

  getSubscriptionStatus: () => Promise<BillingStatus>;

  purchase: (options: { planId: BillingPlanId }) => Promise<{

    started: boolean;

    planId?: BillingPlanId;

  }>;

  restorePurchases: () => Promise<BillingStatus>;

};



type NativeChannelSetting = {

  label?: string;

  sourceApp?: SourceApp | string;

  packageName?: string;

  installed?: boolean;

  enabled?: boolean;

  iconBase64?: string;

  accentColor?: string;

};



const STORAGE_KEY = "tekpanel:phase1:messages";

const CHANNEL_STORAGE_KEY = "tekpanel:enabledChannels";

const TRIAL_STARTED_KEY = "tekpanel:trialStartedAt";

const PERMISSION_EXPERIMENT_VARIANT_KEY = "tekpanel:permissionExperimentVariant";

const PERMISSION_EXPERIMENT_EVENTS_KEY = "tekpanel:permissionExperimentEvents";

const INBOX_VIEW_FILTER_KEY = "tekpanel:inboxViewFilter";

const DIGEST_MODE_KEY = "tekpanel:digestMode";

const INTERRUPT_BUDGET_KEY = "tekpanel:interruptBudget";

const TRIAL_DAYS = 3;

const NativeInbox = registerPlugin<NativeInboxPlugin>("TekPanelInbox");

const NativeBilling = registerPlugin<NativeBillingPlugin>("TekPanelBilling");



const fallbackBillingPlans: BillingPlan[] = [

  {

    available: true,

    id: "monthly",

    label: "1 ay",

    price: "$5",

    productId: "tekpanel_pro",

    saving: "Aylık kullanım",

  },

  {

    available: true,

    id: "quarterly",

    label: "3 ay",

    price: "$10",

    productId: "tekpanel_pro",

    saving: "1 ay avantajlı",

  },

  {

    available: true,

    id: "semiannual",

    label: "6 ay",

    price: "$20",

    productId: "tekpanel_pro",

    saving: "2 ay avantajlı",

  },

  {

    available: true,

    id: "yearly",

    label: "12 ay",

    price: "$45",

    productId: "tekpanel_pro",

    saving: "3 ay avantajlı",

  },

];



const sourceApps: SourceApp[] = [

  "WhatsApp",

  "Instagram",

  "Facebook",

  "TikTok",

  "X / Twitter",

  "SMS",

  "Diger",

];



type SourceTheme = {

  badgeClass: string;

  borderClass: string;

  chipClass: string;

  cardClass: string;

  accentClass: string;

  label: string;

  icon?: SimpleIcon;

};



const sourceThemes: Record<SourceApp, SourceTheme> = {

  WhatsApp: {

    badgeClass: "bg-[#25D366] text-white",

    borderClass: "border-emerald-300",

    chipClass: "bg-emerald-900/40 text-emerald-300 ring-emerald-700",

    cardClass: "bg-[var(--card)] ring-emerald-900",

    accentClass: "bg-[#25D366]",

    label: "WA",

    icon: siWhatsapp,

  },

  Instagram: {

    badgeClass: "bg-gradient-to-br from-[#F58529] via-[#DD2A7B] to-[#8134AF] text-white",

    borderClass: "border-fuchsia-300",

    chipClass: "bg-fuchsia-900/40 text-fuchsia-300 ring-fuchsia-700",

    cardClass: "bg-[var(--card)] ring-fuchsia-900",

    accentClass: "bg-gradient-to-b from-[#F58529] via-[#DD2A7B] to-[#8134AF]",

    label: "IG",

    icon: siInstagram,

  },

  Facebook: {

    badgeClass: "bg-[#1877F2] text-white",

    borderClass: "border-blue-300",

    chipClass: "bg-blue-900/40 text-blue-300 ring-blue-700",

    cardClass: "bg-[var(--card)] ring-blue-900",

    accentClass: "bg-[#1877F2]",

    label: "FB",

    icon: siFacebook,

  },

  TikTok: {

    badgeClass: "bg-zinc-950 text-white",

    borderClass: "border-cyan-300",

    chipClass: "bg-cyan-900/40 text-cyan-300 ring-cyan-700",

    cardClass: "bg-[var(--card)] ring-cyan-900",

    accentClass: "bg-zinc-950",

    label: "TT",

    icon: siTiktok,

  },

  "X / Twitter": {

    badgeClass: "bg-zinc-950 text-white",

    borderClass: "border-zinc-300",

    chipClass: "bg-zinc-800 text-zinc-300 ring-zinc-600",

    cardClass: "bg-[var(--card)] ring-zinc-700",

    accentClass: "bg-zinc-950",

    label: "X",

    icon: siX,

  },

  SMS: {

    badgeClass: "bg-[#1A73E8] text-white",

    borderClass: "border-amber-300",

    chipClass: "bg-amber-900/40 text-amber-300 ring-amber-700",

    cardClass: "bg-[var(--card)] ring-amber-900",

    accentClass: "bg-[#1A73E8]",

    label: "SMS",

    icon: siGooglemessages,

  },

  Diger: {

    badgeClass: "bg-stone-700 text-white",

    borderClass: "border-stone-300",

    chipClass: "bg-stone-800 text-stone-300 ring-stone-600",

    cardClass: "bg-[var(--card)] ring-stone-700",

    accentClass: "bg-stone-700",

    label: "DG",

  },

};



const sourceThemeFor = (sourceApp: SourceApp) =>

  sourceThemes[sourceApp] ?? sourceThemes.Diger;



const sourceDisplayLabel = (sourceApp: SourceApp) =>

  sourceApp === "Diger" ? "Diğer" : sourceApp;



const brandIconFor = (

  sourceApp: SourceApp,

  sourcePackage?: string,

): SimpleIcon | undefined => {

  if (sourcePackage === "com.facebook.orca") {

    return siMessenger;

  }



  return sourceThemeFor(sourceApp).icon;

};



function BrandIcon({

  className = "h-4 w-4",

  icon,

  label,

}: {

  className?: string;

  icon?: SimpleIcon;

  label: string;

}) {

  if (!icon) {

    return <span className="text-[9px] font-black tracking-[0.08em]">{label}</span>;

  }



  return (

    <svg

      aria-hidden="true"

      className={className}

      role="img"

      viewBox="0 0 24 24"

    >

      <path d={icon.path} fill="currentColor" />

    </svg>

  );

}



const fallbackChannels: ChannelSetting[] = [

  {

    enabled: true,

    installed: true,

    label: "WhatsApp",

    packageName: "com.whatsapp",

    sourceApp: "WhatsApp",

    accentColor: "#25D366",

  },

  {

    enabled: true,

    installed: true,

    label: "WhatsApp Business",

    packageName: "com.whatsapp.w4b",

    sourceApp: "WhatsApp",

    accentColor: "#25D366",

  },

  {

    enabled: true,

    installed: true,

    label: "Instagram",

    packageName: "com.instagram.android",

    sourceApp: "Instagram",

    accentColor: "#E1306C",

  },

  {

    enabled: true,

    installed: true,

    label: "TikTok",

    packageName: "com.zhiliaoapp.musically",

    sourceApp: "TikTok",

    accentColor: "#FF2E55",

  },

  {

    enabled: true,

    installed: true,

    label: "X / Twitter",

    packageName: "com.twitter.android",

    sourceApp: "X / Twitter",

    accentColor: "#A3A3A3",

  },

  {

    enabled: true,

    installed: true,

    label: "Messenger",

    packageName: "com.facebook.orca",

    sourceApp: "Facebook",

    accentColor: "#1877F2",

  },

  {

    enabled: true,

    installed: true,

    label: "SMS",

    packageName: "com.google.android.apps.messaging",

    sourceApp: "SMS",

    accentColor: "#1877F2",

  },

];

const fallbackAccentColors: Record<SourceApp, string> = {
  WhatsApp: "#25D366",
  Instagram: "#E1306C",
  Facebook: "#1877F2",
  TikTok: "#FF2E55",
  "X / Twitter": "#A3A3A3",
  SMS: "#1877F2",
  Diger: "#94A3B8",
};

const accentColorForMessage = (
  message: Pick<InboxMessage, "sourceApp" | "sourcePackage">,
  channels: ChannelSetting[],
) =>
  channels.find((channel) =>
    message.sourcePackage
      ? channel.packageName === message.sourcePackage
      : channel.sourceApp === message.sourceApp,
  )?.accentColor ?? fallbackAccentColors[message.sourceApp];



const createId = () =>

  typeof crypto !== "undefined" && "randomUUID" in crypto

    ? crypto.randomUUID()

    : `${Date.now()}-${Math.random().toString(16).slice(2)}`;



const todayISO = () => new Date().toISOString().slice(0, 10);



const safeDateISO = (value: unknown, fallback = new Date()) => {

  const date = value ? new Date(String(value)) : fallback;

  return Number.isNaN(date.getTime()) ? fallback.toISOString() : date.toISOString();

};



const safeDateOnly = (value: unknown) => {

  const text = String(value ?? "").slice(0, 10);

  return /^\d{4}-\d{2}-\d{2}$/.test(text) ? text : todayISO();

};



const buildCustomerId = (sourceApp: SourceApp, senderName: string) =>

  `${sourceApp}:${senderName.trim().toLocaleLowerCase("tr-TR")}`;



const toSourceApp = (value: unknown): SourceApp => {

  const text = String(value ?? "");



  if (text === "Diger") {

    return "Diger";

  }

  if (text === "Telefon") {

    return "SMS";

  }

  if (text === "Messenger") {

    return "Facebook";

  }

  if (text === "SMS") {

    return "SMS";

  }



  return sourceApps.includes(text as SourceApp) ? (text as SourceApp) : "Diger";

};



const normalizeChannelSetting = (

  value: NativeChannelSetting,

): ChannelSetting | null => {

  const packageName = String(value.packageName ?? "").trim();

  const label = String(value.label ?? "").trim();



  if (!packageName || !label) {

    return null;

  }



  return {

    enabled: value.enabled !== false,

    installed: value.installed !== false,

    label,

    packageName,

    sourceApp: toSourceApp(value.sourceApp),

    iconBase64: typeof value.iconBase64 === "string" && value.iconBase64.trim() ? value.iconBase64.trim() : undefined,

    accentColor: typeof value.accentColor === "string" && /^#[0-9a-f]{6}$/i.test(value.accentColor.trim()) ? value.accentColor.trim().toUpperCase() : undefined,

  };

};



const readStoredChannels = () => {

  try {

    const raw = localStorage.getItem(CHANNEL_STORAGE_KEY);

    const enabledPackages = raw ? (JSON.parse(raw) as unknown) : null;

    if (!Array.isArray(enabledPackages)) {

      return fallbackChannels;

    }



    const enabled = new Set(enabledPackages.map((item) => String(item)));

    return fallbackChannels.map((channel) => ({

      ...channel,

      enabled: enabled.has(channel.packageName),

    }));

  } catch {

    return fallbackChannels;

  }

};



const persistStoredChannels = (channels: ChannelSetting[]) => {

  localStorage.setItem(

    CHANNEL_STORAGE_KEY,

    JSON.stringify(

      channels

        .filter((channel) => channel.enabled)

        .map((channel) => channel.packageName),

    ),

  );

};



const toCaptureMethod = (value: unknown): CaptureMethod =>

  ["manual", "paste", "share", "notification"].includes(String(value))

    ? (value as CaptureMethod)

    : "notification";



const toStatus = (value: unknown): MessageStatus =>

  ["new", "follow_up", "replied", "closed"].includes(String(value))

    ? (value as MessageStatus)

    : "new";

const toCommandState = (value: unknown): CommandState | null =>
  ["now", "action", "waiting", "later", "fyi"].includes(String(value))
    ? (value as CommandState)
    : null;

const toInboxView = (value: unknown): InboxView =>
  ["important", "pinned", "snoozed", "archived"].includes(String(value))
    ? (value as InboxView)
    : "inbox";

const toDigestMode = (value: unknown): DigestMode =>
  ["smart", "hourly", "off"].includes(String(value))
    ? (value as DigestMode)
    : "smart";

const toInterruptBudget = (value: unknown): InterruptBudget =>
  ["tight", "normal", "open"].includes(String(value))
    ? (value as InterruptBudget)
    : "normal";



const toPriority = (value: unknown): Priority =>

  ["low", "medium", "high"].includes(String(value))

    ? (value as Priority)

    : "medium";

const dateAfterDaysISO = (days: number) => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  return date.toISOString();
};

const isFutureSnooze = (message: InboxMessage, nowMs = Date.now()) => {
  if (!message.snoozedUntil) {
    return false;
  }

  const snoozedUntil = new Date(message.snoozedUntil).getTime();
  return Number.isFinite(snoozedUntil) && snoozedUntil > nowMs;
};

const isArchived = (message: InboxMessage) => Boolean(message.archivedAt);

const inferTags = (messageText: string) => {
  const normalized = messageText.toLocaleLowerCase("tr-TR");
  const tags: string[] = [];

  if (/\b(acil|hemen|onemli|lutfen)\b/.test(normalized)) {
    tags.push("Acil");
  }

  if (/\b(odeme|fiyat|teklif|ucret|tutar|fatura)\b/.test(normalized)) {
    tags.push("Odeme");
  }

  if (/\b(kargo|teslim|siparis|stok|urun)\b/.test(normalized)) {
    tags.push("Siparis");
  }

  if (/\b(iade|iptal|sikayet|sorun)\b/.test(normalized)) {
    tags.push("Destek");
  }

  return tags.length > 0 ? tags : ["Genel"];
};

const normalizeTags = (value: unknown, messageText: string) => {
  if (!Array.isArray(value)) {
    return inferTags(messageText);
  }

  const tags = value
    .map((tag) => String(tag).trim())
    .filter(Boolean)
    .slice(0, 4);

  return tags.length > 0 ? tags : inferTags(messageText);
};

const normalizeAuditTrail = (value: unknown) => {
  if (!Array.isArray(value)) {
    return [];
  }

  return value.map((item) => String(item).trim()).filter(Boolean).slice(-8);
};



const normalizeStoredMessage = (value: unknown): InboxMessage | null => {

  if (!value || typeof value !== "object") {

    return null;

  }



  const item = value as Partial<InboxMessage>;

  const sourceApp = toSourceApp(item.sourceApp);

  const senderName = String(item.senderName ?? "").trim();

  const messageText = String(item.messageText ?? "").trim();



  if (!senderName || !messageText) {

    return null;

  }



  return {

    id: String(item.id ?? createId()),

    sourceApp,

    sourcePackage: String(item.sourcePackage ?? ""),

    notificationKey: String(item.notificationKey ?? ""),

    senderName,

    messageText,

    receivedAt: safeDateISO(item.receivedAt),

    captureMethod: toCaptureMethod(item.captureMethod),

    status: toStatus(item.status),

    commandState: toCommandState(item.commandState) ?? undefined,

    priority: toPriority(item.priority),

    assignee: String(item.assignee ?? "Atanmamis"),

    notes: String(item.notes ?? ""),

    nextAction: String(item.nextAction ?? "Cevap ver"),

    followUpDate: safeDateOnly(item.followUpDate),

    tags: normalizeTags(item.tags, messageText),

    auditTrail: normalizeAuditTrail(item.auditTrail),

    customerId:

      String(item.customerId ?? "").startsWith("Telefon:")

        ? buildCustomerId(sourceApp, senderName)

        : item.customerId ?? buildCustomerId(sourceApp, senderName),

    isPinned: item.isPinned === true,

    snoozedUntil: item.snoozedUntil ? safeDateISO(item.snoozedUntil) : undefined,

    archivedAt: item.archivedAt ? safeDateISO(item.archivedAt) : undefined,

  };

};



const fromNativeMessage = (message: NativeCapturedMessage): InboxMessage | null => {

  const sourceApp = toSourceApp(message.sourceApp);

  const senderName = String(message.senderName ?? "").trim() || "Yakalanan mesaj";

  const messageText = String(message.messageText ?? "").trim();



  if (!messageText) {

    return null;

  }



  return {

    id: String(message.id ?? createId()),

    sourceApp,

    sourcePackage: String(message.sourcePackage ?? ""),

    notificationKey: String(message.notificationKey ?? ""),

    senderName,

    messageText,

    receivedAt: safeDateISO(message.receivedAt),

    captureMethod: toCaptureMethod(message.captureMethod),

    status: "new",

    commandState: undefined,

    priority: "medium",

    assignee: "Atanmamis",

    notes: "",

    nextAction: "Cevap ver",

    followUpDate: todayISO(),

    tags: inferTags(messageText),

    auditTrail: [`${formatDateTime(safeDateISO(message.receivedAt))}: Bildirim yakalandi`],

    customerId: buildCustomerId(sourceApp, senderName),

    isPinned: false,

    snoozedUntil: undefined,

    archivedAt: undefined,

  };

};



const readStoredMessages = () => {

  const resetCorruptedStorage = () => {

    try {

      localStorage.setItem(STORAGE_KEY, "[]");

    } catch {

      // Storage can be unavailable in restricted browser contexts.

    }

  };

  try {

    const raw = localStorage.getItem(STORAGE_KEY);

    const parsed = raw ? (JSON.parse(raw) as unknown) : [];



    if (!Array.isArray(parsed)) {

      resetCorruptedStorage();

      return [];

    }



    return parsed

      .map((item) => normalizeStoredMessage(item))

      .filter((message): message is InboxMessage => Boolean(message));

  } catch {

    resetCorruptedStorage();

    return [];

  }

};



const readPermissionExperimentVariant = (): PermissionExperimentVariant => {

  try {

    const stored = localStorage.getItem(PERMISSION_EXPERIMENT_VARIANT_KEY);

    if (stored === "direct" || stored === "primed") {

      return stored;

    }



    const nextVariant: PermissionExperimentVariant =

      Math.random() < 0.5 ? "direct" : "primed";

    localStorage.setItem(PERMISSION_EXPERIMENT_VARIANT_KEY, nextVariant);

    return nextVariant;

  } catch {

    return "primed";

  }

};



const trackPermissionExperimentEvent = (

  variant: PermissionExperimentVariant | null,

  eventName: string,

) => {

  try {

    const raw = localStorage.getItem(PERMISSION_EXPERIMENT_EVENTS_KEY);

    const parsed = raw ? (JSON.parse(raw) as unknown) : [];

    const events = Array.isArray(parsed) ? parsed : [];

    events.push({

      eventName,

      timestamp: new Date().toISOString(),

      variant: variant ?? "unknown",

    });

    localStorage.setItem(

      PERMISSION_EXPERIMENT_EVENTS_KEY,

      JSON.stringify(events.slice(-100)),

    );

  } catch {

    // Analytics is best-effort in the local experiment build.

  }

};



const sortByNewest = (messages: InboxMessage[]) =>

  [...messages].sort(

    (left, right) =>

      new Date(right.receivedAt).getTime() -

      new Date(left.receivedAt).getTime(),

  );

const conversationKeyFor = (message: InboxMessage) => {
  const base =
    message.customerId && message.customerId.trim().length > 0
      ? message.customerId
      : `${message.sourceApp}:${message.senderName}`;

  return base.trim().toLocaleLowerCase("tr-TR");
};

const groupMessagesIntoConversations = (messages: InboxMessage[]) => {
  const grouped = new Map<string, InboxMessage[]>();

  for (const message of messages) {
    const key = conversationKeyFor(message);
    grouped.set(key, [...(grouped.get(key) ?? []), message]);
  }

  return [...grouped.entries()]
    .map(([id, conversationMessages]) => {
      const sorted = sortByNewest(conversationMessages);
      const latestMessage = sorted[0];

      return {
        id,
        sourceApp: latestMessage.sourceApp,
        sourcePackage: latestMessage.sourcePackage,
        senderName: latestMessage.senderName,
        customerId: latestMessage.customerId,
        messages: sorted,
        latestMessage,
        unreadCount: sorted.length,
      } satisfies Conversation;
    })
    .sort(
      (left, right) =>
        new Date(right.latestMessage.receivedAt).getTime() -
        new Date(left.latestMessage.receivedAt).getTime(),
    );
};



const formatDateTime = (value: string) => {

  const date = new Date(value);



  if (Number.isNaN(date.getTime())) {

    return "Tarih yok";

  }



  return new Intl.DateTimeFormat("tr-TR", {

    day: "2-digit",

    hour: "2-digit",

    minute: "2-digit",

    month: "short",

  }).format(date);

};

const statusLabels: Record<MessageStatus, string> = {
  new: "Acik",
  follow_up: "Takip",
  replied: "Cevaplandi",
  closed: "Kapandi",
};

const priorityLabels: Record<Priority, string> = {
  low: "Dusuk",
  medium: "Normal",
  high: "Acil",
};

const commandStateLabels: Record<CommandState, string> = {
  now: "Simdi",
  action: "Aksiyon",
  waiting: "Yanit",
  later: "Sonra",
  fyi: "FYI",
};

const commandStateLongLabels: Record<CommandState, string> = {
  now: "Simdi bak",
  action: "Aksiyon gerekli",
  waiting: "Yanit bekliyor",
  later: "Sonra",
  fyi: "Bilgi / FYI",
};

const digestModeLabels: Record<DigestMode, string> = {
  smart: "Akilli",
  hourly: "Saatlik",
  off: "Kapali",
};

const interruptBudgetLabels: Record<InterruptBudget, string> = {
  tight: "3/saat",
  normal: "6/saat",
  open: "Limitsiz",
};

const inboxViewLabels: Record<InboxView, string> = {
  inbox: "Gelen",
  important: "Onemli",
  pinned: "Yildizli",
  snoozed: "Ertelenen",
  archived: "Arsiv",
};

const inboxViewOptions: InboxView[] = [
  "inbox",
  "important",
  "pinned",
  "snoozed",
  "archived",
];

const localSignalFor = (message: InboxMessage) => {
  const text = `${message.senderName} ${message.messageText} ${message.tags.join(" ")} ${message.nextAction}`.toLocaleLowerCase("tr-TR");
  const hasQuestion = message.messageText.includes("?");
  const hasUrgent = /\b(acil|hemen|patron|anne|son odeme|son tarih|kritik|onemli)\b/.test(text);
  const hasAction = /\b(musait|gonder|yollar|odeme|teklif|randevu|fiyat|incele|ara|donus|cevap|adres|uygun|bilgi)\b/.test(text);
  const hasWaiting = message.status === "follow_up" || /\b(bekliyorum|bekliyor|donus bekli|takip|haber ver)\b/.test(text);
  const hasFyi = /\b(tesekkur|tesekkurler|tamam|begendi|like|kampanya|indirim|duyuru|bilgi)\b/.test(text);

  if (message.status === "closed" || message.status === "replied") {
    return { state: "fyi" as CommandState, reason: "Kapanmis veya cevaplanmis" };
  }

  if (message.commandState) {
    return {
      state: message.commandState,
      reason: `Elle ${commandStateLongLabels[message.commandState]} secildi`,
    };
  }

  if (message.priority === "high" || hasUrgent) {
    return { state: "now" as CommandState, reason: "Acil/VIP sinyali var" };
  }

  if (hasWaiting) {
    return { state: "waiting" as CommandState, reason: "Takip veya yanit bekleme sinyali var" };
  }

  if (hasQuestion || hasAction) {
    return { state: "action" as CommandState, reason: hasQuestion ? "Soru iceriyor" : "Aksiyon kelimesi yakalandi" };
  }

  if (hasFyi || message.priority === "low") {
    return { state: "fyi" as CommandState, reason: "Dusuk onemli bilgi/FYI" };
  }

  return { state: "later" as CommandState, reason: "Acil degil, sonra bakilabilir" };
};

const quickReplyTemplates = [
  "Merhaba, mesajinizi aldik. Kisa sure icinde donus yapacagiz.",
  "Uygun saatleri kontrol edip size hemen bilgi vereyim.",
  "Adres ve detay bilgisini paylasir misiniz?",
  "Tesekkurler, isleminizi takip listeme aldim.",
];

const tagOptions = ["Acil", "Odeme", "Siparis", "Destek", "VIP", "Genel"];

const assigneeOptions = ["Atanmamis", "Ben", "Merve", "Can"];

const automationRules = [
  {
    title: "Acil kelimeleri one al",
    description: "acil, hemen, onemli gecen bildirimler acil olur.",
    active: true,
  },
  {
    title: "Odeme ve teklif etiketle",
    description: "fiyat, teklif, fatura ve odeme mesajlari Odeme etiketini alir.",
    active: true,
  },
  {
    title: "Siparis akisini ayir",
    description: "kargo, teslim, stok ve urun mesajlari Siparis etiketini alir.",
    active: true,
  },
];

const formatFollowUpDate = (value: string) => {
  const date = new Date(`${value}T12:00:00`);

  if (Number.isNaN(date.getTime())) {
    return "Tarih yok";
  }

  return new Intl.DateTimeFormat("tr-TR", {
    day: "2-digit",
    month: "short",
  }).format(date);
};

const responseAgeLabel = (value: string) => {
  const ageMs = Date.now() - new Date(value).getTime();

  if (!Number.isFinite(ageMs) || ageMs < 0) {
    return "Yeni";
  }

  const minutes = Math.floor(ageMs / 60_000);
  if (minutes < 60) {
    return `${Math.max(minutes, 1)} dk`;
  }

  const hours = Math.floor(minutes / 60);
  return `${hours} sa`;
};

const slaStateFor = (message: InboxMessage) => {
  if (message.status === "closed" || message.status === "replied") {
    return { label: "Tamam", tone: "ok" };
  }

  const ageMs = Date.now() - new Date(message.receivedAt).getTime();
  const minutes = Number.isFinite(ageMs) ? Math.max(1, Math.floor(ageMs / 60_000)) : 1;

  if (message.priority === "high" || minutes >= 60) {
    return { label: minutes >= 60 ? `${Math.floor(minutes / 60)} sa` : `${minutes} dk`, tone: "risk" };
  }

  if (minutes >= 30) {
    return { label: `${minutes} dk`, tone: "warn" };
  }

  return { label: `${minutes} dk`, tone: "ok" };
};

const auditLabelForPatch = (patch: Partial<InboxMessage>) => {
  if (patch.assignee) {
    return `Atama: ${patch.assignee}`;
  }

  if (patch.status) {
    return `Durum: ${statusLabels[patch.status]}`;
  }

  if (patch.commandState) {
    return `Komut: ${commandStateLongLabels[patch.commandState]}`;
  }

  if (patch.priority) {
    return `Oncelik: ${priorityLabels[patch.priority]}`;
  }

  if (patch.tags) {
    return `Etiketler: ${patch.tags.join(", ")}`;
  }

  if (patch.followUpDate) {
    return `Takip: ${formatFollowUpDate(patch.followUpDate)}`;
  }

  if (typeof patch.isPinned === "boolean") {
    return patch.isPinned ? "Yildizlandi" : "Yildiz kaldirildi";
  }

  if (patch.snoozedUntil) {
    return `Ertelendi: ${formatFollowUpDate(patch.snoozedUntil)}`;
  }

  if (patch.snoozedUntil === undefined && Object.prototype.hasOwnProperty.call(patch, "snoozedUntil")) {
    return "Erteleme kaldirildi";
  }

  if (patch.archivedAt) {
    return "Arsivlendi";
  }

  if (patch.archivedAt === undefined && Object.prototype.hasOwnProperty.call(patch, "archivedAt")) {
    return "Arsivden cikarildi";
  }

  if (typeof patch.notes === "string") {
    return "Ic not guncellendi";
  }

  return "Kayit guncellendi";
};





export default function Home() {



  const [messages, setMessages] = useState<InboxMessage[]>([]);

  const [channels, setChannels] = useState<ChannelSetting[]>(fallbackChannels);

  const [channelUndo, setChannelUndo] = useState<ChannelUndoState>(null);

  const [activeTab, setActiveTab] = useState<ActiveTab>("messages");

  const [selectedConversationId, setSelectedConversationId] = useState<string | null>(null);

  const [searchQuery, setSearchQuery] = useState("");

  const [replyDraft, setReplyDraft] = useState("");

  const [yumChannelFilter, setYumChannelFilter] = useState<YumChannelFilter>("all");

  const [isYumStatusOpen, setIsYumStatusOpen] = useState(false);

  const [sentReplies, setSentReplies] = useState<Record<string, Array<{ text: string; time: string }>>>({});

  const [isChannelPanelOpen, setIsChannelPanelOpen] = useState(false);

  const [selectedChannelPackage] =

    useState<string>("all");

  const [selectedInboxView, setSelectedInboxView] = useState<InboxView>("inbox");

  const [digestMode, setDigestMode] = useState<DigestMode>("smart");

  const [interruptBudget, setInterruptBudget] =

    useState<InterruptBudget>("normal");

  const [isDayDigestOpen, setIsDayDigestOpen] = useState(false);

  const [isNotificationAccessEnabled, setIsNotificationAccessEnabled] =

    useState<boolean | null>(null);

  const [permissionExperimentVariant, setPermissionExperimentVariant] =

    useState<PermissionExperimentVariant | null>(null);

  const [isPermissionPrimerOpen, setIsPermissionPrimerOpen] = useState(false);

  const [billingPlans, setBillingPlans] =

    useState<BillingPlan[]>(fallbackBillingPlans);

  const [isSubscriptionActive, setIsSubscriptionActive] = useState(false);

  const [isBillingAvailable, setIsBillingAvailable] = useState(false);

  const [billingMessage, setBillingMessage] = useState("");

  const [isBillingSheetOpen, setIsBillingSheetOpen] = useState(false);

  const [billingBusyPlan, setBillingBusyPlan] = useState<BillingPlanId | "restore" | null>(null);

  const [trialStartedAt, setTrialStartedAt] = useState<number | null>(null);

  const [now, setNow] = useState(() => Date.now());

  const hasLoadedStorage = useRef(false);
  const isBillingSheetOpenRef = useRef(false);
  const isChannelPanelOpenRef = useRef(false);
  const isPermissionPrimerOpenRef = useRef(false);
  const activeTabRef = useRef<ActiveTab>("messages");
  const selectedConversationIdRef = useRef<string | null>(null);
  const hasTrackedPermissionGrant = useRef(false);
  const isNative = useMemo(() => Capacitor.isNativePlatform(), []);

  const enabledChannelCount = useMemo(

    () => channels.filter((channel) => channel.enabled).length,

    [channels],

  );



  const applyBillingStatus = useCallback((status: BillingStatus) => {

    const nextPlans =

      Array.isArray(status.plans) && status.plans.length > 0

        ? fallbackBillingPlans.map((fallback) => {

            const nativePlan = status.plans?.find((plan) => plan.id === fallback.id);

            return nativePlan ? { ...fallback, ...nativePlan } : fallback;

          })

        : fallbackBillingPlans;



    setBillingPlans(nextPlans);

    setIsSubscriptionActive(Boolean(status.active));

    setIsBillingAvailable(Boolean(status.available));

    setBillingMessage(String(status.message ?? ""));

  }, []);



  const refreshBillingStatus = useCallback(async () => {

    if (!Capacitor.isNativePlatform()) {

      setBillingPlans(fallbackBillingPlans);

      setIsBillingAvailable(false);

      setIsSubscriptionActive(false);

      setBillingMessage("Ödeme Google Play sürümünde aktif olur.");

      return;

    }



    try {

      const status = await NativeBilling.getSubscriptionStatus();

      applyBillingStatus(status);

    } catch (error) {

      setBillingPlans(fallbackBillingPlans);

      setIsBillingAvailable(false);

      setBillingMessage(

        error instanceof Error

          ? error.message

          : "Google Play ödeme durumu okunamadı.",

      );

    }

  }, [applyBillingStatus]);



  const purchasePlan = useCallback(

    async (planId: BillingPlanId) => {

      if (!Capacitor.isNativePlatform()) {

        setBillingMessage("Satın alma Google Play sürümünde çalışır.");

        return;

      }



      setBillingBusyPlan(planId);

      setBillingMessage("");



      try {

        await NativeBilling.purchase({ planId });

        window.setTimeout(() => {

          void refreshBillingStatus();

        }, 1400);

      } catch (error) {

        setBillingMessage(

          error instanceof Error ? error.message : "Satın alma başlatılamadı.",

        );

      } finally {

        setBillingBusyPlan(null);

      }

    },

    [refreshBillingStatus],

  );



  const restorePurchases = useCallback(async () => {

    if (!Capacitor.isNativePlatform()) {

      setBillingMessage("Geri yükleme Google Play sürümünde çalışır.");

      return;

    }



    setBillingBusyPlan("restore");

    setBillingMessage("");



    try {

      const status = await NativeBilling.restorePurchases();

      applyBillingStatus(status);

      setBillingMessage(status.active ? "Abonelik aktif." : "Aktif abonelik bulunamadı.");

    } catch (error) {

      setBillingMessage(

        error instanceof Error ? error.message : "Satın almalar geri yüklenemedi.",

      );

    } finally {

      setBillingBusyPlan(null);

    }

  }, [applyBillingStatus]);



  const loadChannelSettings = useCallback(async () => {

    if (!Capacitor.isNativePlatform() || !NativeInbox.readChannelSettings) {

      setChannels(readStoredChannels());

      return;

    }



    try {

      const result = await NativeInbox.readChannelSettings();

      const nativeChannels = Array.isArray(result.channels) ? result.channels : [];

      const normalized = nativeChannels

        .map((channel) => normalizeChannelSetting(channel))

        .filter((channel): channel is ChannelSetting => Boolean(channel));

      setChannels(normalized.length > 0 ? normalized : readStoredChannels());

    } catch {

      setChannels(readStoredChannels());

    }

  }, []);



  const scanInstalledChannels = useCallback(async () => {

    if (!Capacitor.isNativePlatform() || !NativeInbox.scanInstalledChannels) {

      await loadChannelSettings();

      return;

    }



    try {

      const result = await NativeInbox.scanInstalledChannels();

      const nativeChannels = Array.isArray(result.channels) ? result.channels : [];

      const normalized = nativeChannels

        .map((channel) => normalizeChannelSetting(channel))

        .filter((channel): channel is ChannelSetting => Boolean(channel));

      setChannels(normalized.length > 0 ? normalized : readStoredChannels());

    } catch {

      await loadChannelSettings();

    }

  }, [loadChannelSettings]);

  const openInstalledChannelPicker = useCallback(() => {
    setIsChannelPanelOpen(true);
    void scanInstalledChannels();
  }, [scanInstalledChannels]);

  const saveChannelSettings = useCallback(async (nextChannels: ChannelSetting[]) => {

    setChannels(nextChannels);

    persistStoredChannels(nextChannels);



    if (!Capacitor.isNativePlatform() || !NativeInbox.saveEnabledChannels) {

      return;

    }



    try {

      const result = await NativeInbox.saveEnabledChannels({

        packages: nextChannels

          .filter((channel) => channel.enabled)

          .map((channel) => channel.packageName),

      });

      const nativeChannels = Array.isArray(result.channels) ? result.channels : [];

      const normalized = nativeChannels

        .map((channel) => normalizeChannelSetting(channel))

        .filter((channel): channel is ChannelSetting => Boolean(channel));

      if (normalized.length > 0) {

        setChannels(normalized);

        persistStoredChannels(normalized);

      }

    } catch {

      // The local UI still reflects the user's channel choice.

    }

  }, []);



  const refreshNotificationAccess = useCallback(async () => {

    if (!Capacitor.isNativePlatform() || !NativeInbox.isNotificationAccessEnabled) {

      setIsNotificationAccessEnabled(null);

      return;

    }



    try {
      const result = await NativeInbox.isNotificationAccessEnabled();
      const enabled = Boolean(result.enabled);
      setIsNotificationAccessEnabled(enabled);
      if (enabled && !hasTrackedPermissionGrant.current) {
        hasTrackedPermissionGrant.current = true;
        trackPermissionExperimentEvent(permissionExperimentVariant, "permission_granted");
      }
    } catch {
      setIsNotificationAccessEnabled(null);
    }
  }, [permissionExperimentVariant]);


  const openNotificationAccess = useCallback(async () => {

    if (!Capacitor.isNativePlatform() || !NativeInbox.openNotificationAccessSettings) {

      return;

    }



    try {

      trackPermissionExperimentEvent(permissionExperimentVariant, "settings_opened");

      await NativeInbox.openNotificationAccessSettings();

      window.setTimeout(() => {

        void refreshNotificationAccess();

      }, 800);

    } catch {

      // The channel panel stays usable even if Android settings cannot open.

    }

  }, [permissionExperimentVariant, refreshNotificationAccess]);



  const requestNotificationAccess = useCallback(() => {

    trackPermissionExperimentEvent(permissionExperimentVariant, "cta_clicked");

    void openNotificationAccess();

  }, [openNotificationAccess, permissionExperimentVariant]);



  const continueFromPermissionPrimer = useCallback(() => {

    trackPermissionExperimentEvent(permissionExperimentVariant, "primer_accepted");

    setIsPermissionPrimerOpen(false);

    void openNotificationAccess();

  }, [openNotificationAccess, permissionExperimentVariant]);



  useEffect(() => {

    const timer = window.setTimeout(() => {

      setPermissionExperimentVariant(readPermissionExperimentVariant());

    }, 0);



    return () => window.clearTimeout(timer);

  }, []);



  useEffect(() => {

    const timer = window.setTimeout(() => {

      const raw = localStorage.getItem(TRIAL_STARTED_KEY);

      const parsed = raw ? Number(raw) : 0;

      const startedAt = Number.isFinite(parsed) && parsed > 0 ? parsed : Date.now();



      if (!raw) {

        localStorage.setItem(TRIAL_STARTED_KEY, String(startedAt));

      }



      setTrialStartedAt(startedAt);

    }, 0);



    return () => window.clearTimeout(timer);

  }, []);



  useEffect(() => {

    const timer = window.setInterval(() => setNow(Date.now()), 60_000);

    return () => window.clearInterval(timer);

  }, []);



  const toggleChannel = useCallback(

    (packageName: string) => {
      setChannelUndo(null);

      const nextChannels = channels.map((channel) =>

        channel.packageName === packageName

          ? { ...channel, enabled: !channel.enabled }

          : channel,

      );

      void saveChannelSettings(nextChannels);

    },

    [channels, saveChannelSettings],

  );

  const toggleAllChannels = useCallback(() => {

    const shouldEnable = !channels.every((channel) => channel.enabled);
    const previousEnabledCount = channels.filter((channel) => channel.enabled).length;

    const nextChannels = channels.map((channel) => ({

      ...channel,

      enabled: shouldEnable,

    }));

    setChannelUndo({
      channels,
      label: shouldEnable
        ? `${previousEnabledCount} açık kanala geri dön`
        : `${previousEnabledCount} açık kanalı geri getir`,
    });

    void saveChannelSettings(nextChannels);

  }, [channels, saveChannelSettings]);

  const undoChannelBulkChange = useCallback(() => {
    if (!channelUndo) {
      return;
    }

    const previousChannels = channelUndo.channels;
    setChannelUndo(null);
    void saveChannelSettings(previousChannels);
  }, [channelUndo, saveChannelSettings]);

  const markConversationAsRead = useCallback((conversation: Conversation) => {
    const ids = new Set(conversation.messages.map((message) => message.id));
    setMessages((current) => current.filter((message) => !ids.has(message.id)));
    setSelectedConversationId((current) =>
      current === conversation.id ? null : current,
    );
  }, []);

  const clearAllMessages = useCallback(() => {
    if (messages.length > 0 && !window.confirm("Ekrandaki tum mesajlari temizle?")) {
      return;
    }

    setMessages([]);
    setSelectedConversationId(null);
    if (Capacitor.isNativePlatform()) {
      void NativeInbox.clearCapturedMessages();
    }
  }, [messages.length]);

  const updateConversationMessages = useCallback(
    (conversation: Conversation, patch: Partial<InboxMessage>) => {
      const ids = new Set(conversation.messages.map((message) => message.id));
      const auditEntry = `${formatDateTime(new Date().toISOString())}: ${auditLabelForPatch(patch)}`;

      setMessages((current) =>
        current.map((message) =>
          ids.has(message.id)
            ? {
                ...message,
                ...patch,
                auditTrail: [...message.auditTrail, auditEntry].slice(-8),
              }
            : message,
        ),
      );
    },
    [],
  );

  const copyReplyTemplate = useCallback(async (template: string) => {
    try {
      await navigator.clipboard?.writeText(template);
    } catch {
      // Clipboard access can be unavailable inside some Android WebViews.
    }
  }, []);

  const openConversation = useCallback(async (conversation: Conversation) => {
    const message = conversation.latestMessage;
    if (
      Capacitor.isNativePlatform() &&
      message.captureMethod === "notification" &&
      message.sourcePackage &&
      NativeInbox.openOriginalNotification
    ) {
      try {
        const result = await NativeInbox.openOriginalNotification({
          notificationKey: message.notificationKey,
          sourcePackage: message.sourcePackage,
          senderName: message.senderName,
          messageText: message.messageText,
        });
        if (result.opened) {
          return;
        }
      } catch {
        // The local conversation remains available when Android cannot route the source notification.
      }
    }
    setSelectedConversationId(conversation.id);
  }, []);



  const syncCapturedMessages = useCallback(async () => {

    if (!Capacitor.isNativePlatform()) {

      return;

    }



    try {

      await NativeInbox.requestNotificationListenerRebind?.();

      const result = await NativeInbox.readCapturedMessages();

      const nativeMessages = Array.isArray(result.messages) ? result.messages : [];

      const captured = nativeMessages

        .map((message) => fromNativeMessage(message))

        .filter((message): message is InboxMessage => Boolean(message));



      if (captured.length > 0) {

        setMessages((current) => {

          const existingIds = new Set(current.map((message) => message.id));

          const fresh = captured.filter((message) => !existingIds.has(message.id));

          return fresh.length > 0 ? sortByNewest([...fresh, ...current]) : current;

        });

      }



      await NativeInbox.clearCapturedMessages();

    } catch {

      // The screen stays passive; Android keeps capture details internally.

    }

  }, []);



  useEffect(() => {

    const timer = window.setTimeout(() => {

      setMessages(sortByNewest(readStoredMessages()));

      setSelectedInboxView(toInboxView(localStorage.getItem(INBOX_VIEW_FILTER_KEY)));

      setDigestMode(toDigestMode(localStorage.getItem(DIGEST_MODE_KEY)));

      setInterruptBudget(toInterruptBudget(localStorage.getItem(INTERRUPT_BUDGET_KEY)));

      hasLoadedStorage.current = true;

      void loadChannelSettings();

      void refreshNotificationAccess();

      void refreshBillingStatus();



      if (Capacitor.isNativePlatform()) {

        window.setTimeout(() => {

          void syncCapturedMessages();

        }, 250);

      }

    }, 0);



    return () => window.clearTimeout(timer);

  }, [loadChannelSettings, refreshBillingStatus, refreshNotificationAccess, syncCapturedMessages]);



  useEffect(() => {

    if (hasLoadedStorage.current) {

      localStorage.setItem(STORAGE_KEY, JSON.stringify(messages));

    }

  }, [messages]);

  useEffect(() => {

    if (hasLoadedStorage.current) {

      localStorage.setItem(INBOX_VIEW_FILTER_KEY, selectedInboxView);

    }

  }, [selectedInboxView]);

  useEffect(() => {

    if (hasLoadedStorage.current) {

      localStorage.setItem(DIGEST_MODE_KEY, digestMode);

    }

  }, [digestMode]);

  useEffect(() => {

    if (hasLoadedStorage.current) {

      localStorage.setItem(INTERRUPT_BUDGET_KEY, interruptBudget);

    }

  }, [interruptBudget]);



  useEffect(() => {

    if (!isNative) {

      return;

    }



    const syncSilently = () => {

      void syncCapturedMessages();

    };



    const handleVisibilityChange = () => {

      if (!document.hidden) {

        syncSilently();

        void refreshNotificationAccess();

        void refreshBillingStatus();

      }

    };



    const interval = window.setInterval(syncSilently, 3000);

    const handleFocus = () => {

      syncSilently();

      void refreshNotificationAccess();

      void refreshBillingStatus();

    };

    window.addEventListener("focus", handleFocus);

    document.addEventListener("visibilitychange", handleVisibilityChange);



    return () => {

      window.clearInterval(interval);

      window.removeEventListener("focus", handleFocus);

      document.removeEventListener("visibilitychange", handleVisibilityChange);

    };

  }, [isNative, refreshBillingStatus, refreshNotificationAccess, syncCapturedMessages]);



  useEffect(() => {

    isBillingSheetOpenRef.current = isBillingSheetOpen;

  }, [isBillingSheetOpen]);



  useEffect(() => {

    isChannelPanelOpenRef.current = isChannelPanelOpen;

  }, [isChannelPanelOpen]);

  useEffect(() => {
    isPermissionPrimerOpenRef.current = isPermissionPrimerOpen;
  }, [isPermissionPrimerOpen]);

  useEffect(() => {
    activeTabRef.current = activeTab;
  }, [activeTab]);

  useEffect(() => {
    selectedConversationIdRef.current = selectedConversationId;
  }, [selectedConversationId]);



  useEffect(() => {

    if (!isNative) {

      return;

    }



    const closeTopLayerOrStay = () => {

      if (isBillingSheetOpenRef.current) {

        setIsBillingSheetOpen(false);

      } else if (isChannelPanelOpenRef.current) {

        setIsChannelPanelOpen(false);

      } else if (isPermissionPrimerOpenRef.current) {

        setIsPermissionPrimerOpen(false);

      } else if (selectedConversationIdRef.current) {

        setSelectedConversationId(null);

      } else if (activeTabRef.current !== "messages") {

        setActiveTab("messages");

      } else {

        void App.exitApp();

      }



      window.history.pushState({ tekpanelGuard: true }, "");

    };



    let isMounted = true;

    let removeBackButtonListener: (() => void) | undefined;



    window.history.replaceState({ tekpanel: true }, "");

    window.history.pushState({ tekpanelGuard: true }, "");

    window.addEventListener("popstate", closeTopLayerOrStay);



    void App.addListener("backButton", closeTopLayerOrStay).then((listener) => {

      if (!isMounted) {

        void listener.remove();

        return;

      }



      removeBackButtonListener = () => {

        void listener.remove();

      };

    });



    return () => {

      isMounted = false;

      window.removeEventListener("popstate", closeTopLayerOrStay);

      removeBackButtonListener?.();

    };

  }, [isNative]);



  const sortedMessages = useMemo(() => sortByNewest(messages), [messages]);

  const channelMessageCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const message of messages) {
      const packageName = message.sourcePackage?.trim();
      if (packageName) {
        counts.set(packageName, (counts.get(packageName) ?? 0) + 1);
      }
    }
    return counts;
  }, [messages]);

  const rankedChannels = useMemo(
    () =>
      [...channels].sort((left, right) => {
        const countDifference =
          (channelMessageCounts.get(right.packageName) ?? 0) -
          (channelMessageCounts.get(left.packageName) ?? 0);
        return countDifference !== 0
          ? countDifference
          : left.label.localeCompare(right.label, "tr", { sensitivity: "base" });
      }),
    [channelMessageCounts, channels],
  );

  const conversations = useMemo(
    () => groupMessagesIntoConversations(sortedMessages),
    [sortedMessages],
  );

  const enabledChannels = useMemo(

    () => channels.filter((channel) => channel.enabled),

    [channels],

  );

  const areAllChannelsEnabled = useMemo(

    () => channels.length > 0 && channels.every((channel) => channel.enabled),

    [channels],

  );

  const effectiveSelectedChannelPackage = useMemo(

    () =>

      selectedChannelPackage !== "all" &&

      enabledChannels.some(

        (channel) => channel.packageName === selectedChannelPackage,

      )

        ? selectedChannelPackage

        : "all",

    [enabledChannels, selectedChannelPackage],

  );

  const selectedChannel = useMemo(

    () =>

      effectiveSelectedChannelPackage === "all"

        ? null

        : channels.find(

            (channel) => channel.packageName === effectiveSelectedChannelPackage,

          ) ??

          null,

    [channels, effectiveSelectedChannelPackage],

  );

  const channelMessages = useMemo(() => {

    if (!selectedChannel) {

      return sortedMessages;

    }



    return sortedMessages.filter((message) => {

      if (message.sourcePackage) {

        return message.sourcePackage === selectedChannel.packageName;

      }



      return message.sourceApp === selectedChannel.sourceApp;

    });

  }, [selectedChannel, sortedMessages]);

  const visibleMessages = useMemo(() => {
    const nowMs = now;

    return channelMessages.filter((message) => {
      const archived = isArchived(message);
      const snoozed = isFutureSnooze(message, nowMs);
      const signal = localSignalFor(message).state;

      if (selectedInboxView === "archived") {
        return archived;
      }

      if (selectedInboxView === "snoozed") {
        return !archived && snoozed;
      }

      if (archived || snoozed) {
        return false;
      }

      if (selectedInboxView === "pinned") {
        return message.isPinned;
      }

      if (selectedInboxView === "important") {
        return signal === "now" || signal === "action" || signal === "waiting";
      }

      return true;
    });
  }, [channelMessages, now, selectedInboxView]);

  const channelConversations = useMemo(
    () => groupMessagesIntoConversations(visibleMessages),
    [visibleMessages],
  );

  const visibleConversations = useMemo(() => {
    const query = searchQuery.trim().toLocaleLowerCase("tr-TR");
    const source = yumChannelFilter === "all"
      ? null
      : yumChannelFilter === "whatsapp"
        ? "WhatsApp"
        : yumChannelFilter === "instagram"
          ? "Instagram"
          : "Facebook";

    return channelConversations.filter((conversation) => {
      if (source && conversation.sourceApp !== source) return false;
      if (!query) return true;
      return `${conversation.senderName} ${conversation.latestMessage.messageText} ${conversation.sourceApp}`
        .toLocaleLowerCase("tr-TR")
        .includes(query);
    });
  }, [channelConversations, searchQuery, yumChannelFilter]);

  const selectedConversation = useMemo(
    () =>
      selectedConversationId === null
        ? null
        : conversations.find(
            (conversation) => conversation.id === selectedConversationId,
          ) ?? null,
    [conversations, selectedConversationId],
  );

  const triageMessages = useMemo(
    () => channelMessages.filter((message) => !isArchived(message) && !isFutureSnooze(message, now)),
    [channelMessages, now],
  );

  const triageConversations = useMemo(
    () => groupMessagesIntoConversations(triageMessages),
    [triageMessages],
  );

  const smartViewCounts = useMemo(() => {
    const counts: Record<InboxView, number> = {
      inbox: 0,
      important: 0,
      pinned: 0,
      snoozed: 0,
      archived: 0,
    };

    for (const message of channelMessages) {
      const archived = isArchived(message);
      const snoozed = isFutureSnooze(message, now);
      const signal = localSignalFor(message).state;

      if (archived) {
        counts.archived += 1;
        continue;
      }

      if (snoozed) {
        counts.snoozed += 1;
        continue;
      }

      counts.inbox += 1;

      if (message.isPinned) {
        counts.pinned += 1;
      }

      if (signal === "now" || signal === "action" || signal === "waiting") {
        counts.important += 1;
      }
    }

    return counts;
  }, [channelMessages, now]);

  const commandCounts = useMemo(() => {
    const counts: Record<CommandState, number> = {
      now: 0,
      action: 0,
      waiting: 0,
      later: 0,
      fyi: 0,
    };

    for (const message of triageMessages) {
      counts[localSignalFor(message).state] += 1;
    }

    return counts;
  }, [triageMessages]);

  const unreadTotal = triageConversations.reduce(
    (total, conversation) => total + conversation.unreadCount,
    0,
  );

  const attentionTotal =
    commandCounts.now + commandCounts.action + commandCounts.waiting;

  const responseDebtConversations = triageConversations.filter((conversation) => {
    const state = localSignalFor(conversation.latestMessage).state;
    return (
      conversation.latestMessage.status !== "closed" &&
      conversation.latestMessage.status !== "replied" &&
      (state === "action" || state === "waiting")
    );
  });

  const unassignedTotal = triageConversations.filter(
    (conversation) => conversation.latestMessage.assignee === "Atanmamis",
  ).length;

  const slaRiskTotal = triageConversations.filter(
    (conversation) => slaStateFor(conversation.latestMessage).tone !== "ok",
  ).length;

  const digestPreview = [
    `${attentionTotal} dikkat isteyen is`,
    `${responseDebtConversations.length} cevap borcu`,
    `${slaRiskTotal} SLA riski`,
    `${unassignedTotal} atanmamis`,
    `${commandCounts.later + commandCounts.fyi} digest'e gidecek dusuk oncelik`,
  ].join(" · ");

  const trialEndsAt =

    trialStartedAt === null

      ? null

      : trialStartedAt + TRIAL_DAYS * 24 * 60 * 60 * 1000;

  const trialMsLeft = trialEndsAt === null ? null : trialEndsAt - now;

  const isTrialExpired =

    trialMsLeft !== null && trialMsLeft <= 0 && !isSubscriptionActive;

  const openConversationTotal = triageConversations.filter(
    (conversation) => conversation.latestMessage.status !== "closed",
  ).length;

  const priorityConversations = triageConversations
    .filter((conversation) => {
      const signal = localSignalFor(conversation.latestMessage).state;
      return conversation.latestMessage.priority === "high" || signal === "now" || signal === "action";
    })
    .slice(0, 4);

  if (
    !isBillingSheetOpen &&
    !isTrialExpired &&
    !isPermissionPrimerOpen &&
    (activeTab === "messages" || activeTab === "stats" || activeTab === "channels")
  ) {
    const cannedReplies = [
      "Thanks for reaching out! How can we help?",
      "Our team will get back to you shortly.",
      "Here's more info about our services.",
    ];
    const statusValue = selectedConversation?.latestMessage.status ?? "new";
    const statusLabel = statusValue === "new" ? "New" : statusValue === "closed" ? "Resolved" : "Open";
    const statusClass = statusValue === "new" ? "new" : statusValue === "closed" ? "resolved" : "open";
    const appScreen = selectedConversation ? (
      <section className={`yum-detail-screen yum-accent-${selectedConversation.sourceApp.toLowerCase()}`}>
        <header className="yum-detail-header">
          <button
            type="button"
            className="yum-back-button"
            onClick={() => { setSelectedConversationId(null); setIsYumStatusOpen(false); }}
            aria-label="Back"
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m15 18-6-6 6-6" /></svg>
          </button>
          <div className="yum-detail-identity">
            <h1>{selectedConversation.senderName}</h1>
            <p className={`yum-source-text yum-source-${selectedConversation.sourceApp.toLowerCase().replaceAll(" ", "-").replaceAll("/", "-")}`}>
              {sourceDisplayLabel(selectedConversation.sourceApp)}
            </p>
          </div>
          <button type="button" className={`yum-status-button is-${statusClass}`} onClick={() => setIsYumStatusOpen((open) => !open)} aria-expanded={isYumStatusOpen}>{statusLabel}</button>
          {isYumStatusOpen ? (
            <div className="yum-status-menu">
              {(["new", "follow_up", "closed"] as MessageStatus[]).map((status) => (
                <button key={status} type="button" className={`is-${status === "new" ? "new" : status === "closed" ? "resolved" : "open"}`} onClick={() => { updateConversationMessages(selectedConversation, { status }); setIsYumStatusOpen(false); }}>
                  {status === "new" ? "New" : status === "closed" ? "Resolved" : "Open"}
                </button>
              ))}
            </div>
          ) : null}
        </header>

        <div className="yum-detail-content">
          <div className="yum-message-history">
            {selectedConversation.messages
              .slice()
              .reverse()
              .map((message) => (
                <article key={message.id} className="is-incoming">
                  <p>{message.messageText}</p>
                  <time>{new Date(message.receivedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time>
                </article>
              ))}
            {(sentReplies[selectedConversation.id] ?? []).map((reply, index) => (
              <article key={`${reply.time}-${index}`} className="is-outgoing"><p>{reply.text}</p><time>{reply.time}</time></article>
            ))}
          </div>
          <div className="yum-quick-replies">
            <p>Quick Replies</p>
            {cannedReplies.map((template) => <button key={template} type="button" onClick={() => setReplyDraft(template)}>{template}</button>)}
          </div>
        </div>

        <div className="yum-composer">
          <input
            value={replyDraft}
            onChange={(event) => setReplyDraft(event.target.value)}
            placeholder="Type a reply..."
            aria-label="Reply"
          />
          <button
            type="button"
            aria-label="Send reply"
            disabled={!replyDraft.trim()}
            onClick={() => {
              const reply = replyDraft.trim();
              if (!reply) return;
              const time = new Date().toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" });
              setSentReplies((current) => ({ ...current, [selectedConversation.id]: [...(current[selectedConversation.id] ?? []), { text: reply, time }] }));
              void copyReplyTemplate(reply);
              updateConversationMessages(selectedConversation, { status: "replied" });
              setReplyDraft("");
            }}
          >
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m22 2-7 20-4-9-9-4Z" /><path d="M22 2 11 13" /></svg>
          </button>
        </div>
      </section>
    ) : (
      <>
        <header className="yum-page-header">
          <h1>
            {activeTab === "messages" ? (
              <><span>Single</span><strong>Panel</strong></>
            ) : activeTab === "stats" ? (
              "Stats"
            ) : (
              "Channels"
            )}
          </h1>
          {activeTab === "messages" && unreadTotal > 0 ? <span className="yum-unread-pill">{unreadTotal}</span> : null}
        </header>

        <div className="yum-page-content">
          {activeTab === "messages" ? (
            <>
              <label className="yum-search">
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><circle cx="11" cy="11" r="8" /><path d="m21 21-4.3-4.3" /></svg>
                <input
                  value={searchQuery}
                  onChange={(event) => setSearchQuery(event.target.value)}
                  placeholder="Search conversations..."
                />
              </label>

              <div className="yum-channel-filters" role="group" aria-label="Channel filter">
                {([['all', 'All'], ['whatsapp', 'WhatsApp'], ['instagram', 'Instagram'], ['facebook', 'Facebook']] as const).map(([value, label]) => (
                  <button key={value} type="button" className={yumChannelFilter === value ? "is-active" : ""} onClick={() => setYumChannelFilter(value)}>{label}</button>
                ))}
              </div>

              <div className="yum-conversation-list">
                {visibleConversations.length === 0 ? (
                  <div className="yum-empty-state">
                    No conversations yet.
                  </div>
                ) : (
                  visibleConversations.map((conversation) => {
                    const message = conversation.latestMessage;
                    const sourceClass = message.sourceApp.toLowerCase().replaceAll(" ", "-").replaceAll("/", "-");
                    const accentColor = accentColorForMessage(message, channels);
                    return (
                      <button
                        key={conversation.id}
                        type="button"
                        className={`yum-conversation-row ${conversation.unreadCount > 0 ? "is-unread" : ""}`}
                        data-source={message.sourceApp}
                        onClick={() => void openConversation(conversation)}
                      >
                        <span className="yum-avatar yum-avatar-dot" aria-hidden="true">
                          <i className="yum-app-dot" style={{ backgroundColor: accentColor }} />
                        </span>
                        <span className="yum-row-copy">
                          <strong>{conversation.senderName}</strong>
                          <span>
                            <em className={`yum-source-badge yum-source-${sourceClass}`}>
                              {sourceDisplayLabel(message.sourceApp)}
                            </em>
                            <span className="yum-preview">{message.messageText}</span>
                          </span>
                        </span>
                        <span className="yum-row-meta">
                          <time>
                            {new Date(message.receivedAt).toLocaleTimeString("en-US", {
                              hour: "numeric",
                              minute: "2-digit",
                            })}
                          </time>
                          {conversation.unreadCount > 0 ? <b>{conversation.unreadCount}</b> : null}
                        </span>
                      </button>
                    );
                  })
                )}
              </div>
            </>
          ) : activeTab === "stats" ? (
            <div className="yum-stats-view">
              <div className="yum-stat-grid">
                <article><strong className="is-pink">{unreadTotal}</strong><span>Unread</span></article>
                <article><strong className="is-green">{openConversationTotal}</strong><span>Open</span></article>
                <article><strong className="is-blue">{enabledChannelCount}</strong><span>Channels</span></article>
              </div>
              <p className="yum-section-label">Priority</p>
              <div className="yum-priority-list">
                {(priorityConversations.length > 0 ? priorityConversations : triageConversations.slice(0, 3)).map((conversation) => (
                  <button
                    key={conversation.id}
                    type="button"
                    onClick={() => void openConversation(conversation)}
                  >
                    <i style={{ backgroundColor: accentColorForMessage(conversation.latestMessage, channels) }} />
                    <span><strong>{conversation.senderName}</strong><small>{conversation.latestMessage.messageText}</small></span>
                    <time>{new Date(conversation.latestMessage.receivedAt).toLocaleTimeString("en-US", { hour: "numeric", minute: "2-digit" })}</time>
                  </button>
                ))}
                {triageConversations.length === 0 ? <div className="yum-empty-state">No priority conversations.</div> : null}
              </div>
            </div>
          ) : (
            <div className="yum-channels-view">
              <div className="yum-channel-list">
                {rankedChannels.filter((channel) => channel.enabled).map((channel) => {
                  const sourceClass = channel.sourceApp.toLowerCase().replaceAll(" ", "-").replaceAll("/", "-");
                  const messageCount = channelMessageCounts.get(channel.packageName) ?? 0;
                  return (
                    <button
                      key={channel.packageName}
                      type="button"
                      className="yum-channel-row"
                      data-package={channel.packageName}
                      onClick={() => toggleChannel(channel.packageName)}
                      aria-pressed={channel.enabled}
                    >
                      <span className={`yum-channel-icon yum-avatar-${sourceClass}`}>
                        {channel.iconBase64 ? <img src={`data:image/png;base64,${channel.iconBase64}`} alt="" /> : channel.label.charAt(0).toLocaleUpperCase("tr-TR")}
                      </span>
                      <span className="yum-channel-copy">
                        <strong>{channel.label}</strong>
                        <small className={`yum-source-${sourceClass}`}>
                          {messageCount > 0 ? `${messageCount} messages` : "Connected"}
                        </small>
                      </span>
                      <span className={`yum-switch yum-switch-${sourceClass}`} data-on={channel.enabled}>
                        <i />
                      </span>
                    </button>
                  );
                })}
                {enabledChannelCount === 0 ? <div className="yum-empty-state">No channels connected.</div> : null}
              </div>
              <button type="button" className="yum-add-channel" onClick={openInstalledChannelPicker}><span>+</span> Add channel</button>
              <div className="yum-security-note"><strong>Your data stays private</strong><p>Messages are processed securely on this device.</p>{isNotificationAccessEnabled === false ? <button type="button" onClick={requestNotificationAccess}>Enable notification access</button> : null}</div>
            </div>
          )}
        </div>

        <nav className="yum-bottom-nav" aria-label="Ana menü">
          {([
            ["messages", "Inbox"],
            ["stats", "Stats"],
            ["channels", "Channels"],
          ] as const).map(([tab, label]) => (
            <button
              key={tab}
              type="button"
              className={activeTab === tab ? "is-active" : ""}
              onClick={() => {
                setActiveTab(tab);
                setSelectedConversationId(null);
              }}
            >
              {tab === "messages" ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M21 15a4 4 0 0 1-4 4H8l-5 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4Z" /></svg> : tab === "stats" ? <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path d="M3 3v18h18" /><path d="m7 16 4-5 4 3 5-7" /></svg> : <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="10" /><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20" /></svg>}
              <span>{label}</span>
            </button>
          ))}
        </nav>
      </>
    );

    return (
      <main className="yum-shell">
        <section className="yum-screen">{appScreen}</section>
        {isChannelPanelOpen ? (
          <div className="yum-picker-backdrop" role="presentation" onClick={() => setIsChannelPanelOpen(false)}>
            <section
              className="yum-picker-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="yum-picker-title"
              onClick={(event) => event.stopPropagation()}
            >
              <header className="yum-picker-header">
                <div>
                  <h2 id="yum-picker-title">Add channel</h2>
                  <p>{channels.length} apps - Most active first</p>
                </div>
                <button type="button" onClick={() => setIsChannelPanelOpen(false)} aria-label="Close channel picker">
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round"><path d="m6 6 12 12M18 6 6 18" /></svg>
                </button>
              </header>
              <div className="yum-picker-list">
                {rankedChannels.map((channel) => {
                  const messageCount = channelMessageCounts.get(channel.packageName) ?? 0;
                  return (
                    <button
                      key={channel.packageName}
                      type="button"
                      className="yum-picker-row"
                      data-package={channel.packageName}
                      onClick={() => toggleChannel(channel.packageName)}
                      aria-pressed={channel.enabled}
                    >
                      <span className="yum-picker-icon">
                        {channel.iconBase64 ? <img src={`data:image/png;base64,${channel.iconBase64}`} alt="" /> : channel.label.charAt(0).toLocaleUpperCase("tr-TR")}
                      </span>
                      <span className="yum-picker-copy">
                        <strong>{channel.label}</strong>
                        <small>{messageCount > 0 ? `${messageCount} messages` : "No messages yet"}</small>
                      </span>
                      <span className="yum-switch" data-on={channel.enabled}><i /></span>
                    </button>
                  );
                })}
                {rankedChannels.length === 0 ? <div className="yum-empty-state">No apps found.</div> : null}
              </div>
            </section>
          </div>
        ) : null}
      </main>
    );
  }



  return (

    <main className="singlepanel-shell min-h-screen text-[var(--ink-primary)]">
      {isChannelPanelOpen ? (

        <section className="ledger-panel-in fixed inset-0 z-40 mx-auto flex w-full max-w-[430px] flex-col bg-black/40 px-5 pb-6 pt-8 backdrop-blur-[2px]">

          <div className="channel-sheet mt-auto max-h-[88vh] overflow-y-auto rounded-[20px] p-3">

            <div className="flex items-center gap-4 px-1 pb-5">
              <button
                type="button"
                onClick={() => setIsChannelPanelOpen(false)}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] text-white transition active:scale-[0.97]"
                aria-label="Kapat"
              >
                <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.05"><path d="M15 18l-6-6 6-6"/></svg>
              </button>

              <div className="min-w-0">

                <h2 className="text-[33px] font-black leading-9 tracking-[-0.04em] text-white">Kanallar</h2>

                <p className="mt-1 text-[13px] font-semibold text-[var(--ink-secondary)]">

                  {enabledChannelCount} bagli / {channels.length} kaynak

                </p>

              </div>

            </div>



            <div className="no-scrollbar space-y-2.5 pb-1">

              {channels.length === 0 ? (

                <p className="px-4 py-5 text-[14px] leading-6 text-[var(--ink-secondary)]">

                  Bu telefonda mesaj kanalı bulunamadı.

                </p>

              ) : (

                <>

                  <button

                    type="button"

                    onClick={() => void toggleAllChannels()}

                    className="channel-row flex min-h-[82px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition active:scale-[0.99]"

                    aria-label="Tüm kanalları değiştir"

                    aria-pressed={areAllChannelsEnabled}

                  >

                    <span className="flex min-w-0 items-center gap-3">

                      <span className="channel-all-icon">
                        <span className="channel-all-dot bg-[#ff2e55]" />
                        <span className="channel-all-dot bg-[#1687ff]" />
                        <span className="channel-all-dot bg-[#22c55e]" />
                      </span>

                      <span className="min-w-0">

                      <span className="block text-[22px] font-black leading-6 text-white">

                        Tüm kanallar

                      </span>

                      <span className="mt-0.5 block text-[12px] font-semibold leading-4 text-[var(--ink-muted)]">

                        Toplu değiştirir. Yanlışsa geri alabilirsin.

                      </span>

                      </span>

                    </span>

                    <span className="flex shrink-0 items-center gap-2">
                      <span className="channel-check" data-on={areAllChannelsEnabled}>✓</span>
                      <span className="channel-chevron">›</span>
                    </span>

                  </button>

                  {channelUndo ? (
                    <button
                      type="button"
                      onClick={undoChannelBulkChange}
                      className="channel-undo tap-target flex w-full items-center justify-between rounded-[14px] px-3 py-2.5 text-left text-[14px] font-black text-white transition active:scale-[0.99]"
                    >
                      <span>{channelUndo.label}</span>
                      <span className="text-[12px] text-white/70">Geri al</span>
                    </button>
                  ) : null}



                  {channels.map((channel) => {

                    const theme = sourceThemeFor(channel.sourceApp);



                    return (

                      <button

                        key={channel.packageName}

                        type="button"

                        onClick={() => toggleChannel(channel.packageName)}

                        className="channel-row flex min-h-[88px] w-full items-center justify-between gap-4 px-4 py-3 text-left text-[var(--ink-primary)] transition active:scale-[0.99]"

                        aria-pressed={channel.enabled}

                      >

                        <span className="flex min-w-0 items-center gap-3">

                          <span

                            className={`channel-app-icon flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-[10px] font-black tracking-[0.08em] ${

                              channel.iconBase64 ? "bg-[var(--card)] text-white" : theme.badgeClass

                            }`}

                          >

                            {channel.iconBase64 ? (

                              <img

                                src={`data:image/png;base64,${channel.iconBase64}`}

                                alt=""

                                className="h-11 w-11 rounded-xl object-contain"

                              />

                            ) : (

                              <BrandIcon

                                className="h-9 w-9"

                                icon={brandIconFor(channel.sourceApp, channel.packageName)}

                                label={theme.label}

                              />

                            )}

                          </span>

                          <span className="block min-w-0">

                            <span className="block truncate text-[22px] font-black leading-7 text-white">

                              {channel.label}

                            </span>

                            <span className="mt-0.5 block truncate text-[16px] font-medium text-[#B9C4DC]">

                              <span className={channel.enabled ? "text-[#22C55E]" : "text-[#64748B]"}>●</span> {channel.enabled ? "Bagli" : "Kapali"}

                            </span>

                          </span>

                        </span>

                        <span className="flex shrink-0 items-center gap-2">
                          <span className="channel-check" data-on={channel.enabled}>✓</span>
                          <span className="channel-chevron">›</span>
                        </span>

                      </button>

                    );

                  })}

                </>

              )}

            </div>



            <div className="grid gap-2.5 pt-2.5">
              <button

                type="button"

                onClick={() => void scanInstalledChannels()}

                className="channel-add tap-target flex w-full items-center justify-between px-4 py-2.5 text-left text-[14px] font-bold leading-5 text-white transition active:scale-[0.99]"

              >

                Kanal ekle / telefondaki uygulamaları tara

                <span className="text-[18px] leading-none">+</span>

              </button>

            </div>

          </div>

        </section>

      ) : null}

      {isPermissionPrimerOpen ? (
        <section className="fixed inset-0 z-50 mx-auto flex w-full max-w-[430px] items-end bg-black/70 px-3 pb-3">
          <div className="sheet-up w-full rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface)] p-4">
            <p className="text-[11px] font-bold uppercase text-[var(--ink-muted)]">
              Bildirim erişimi
            </p>
            <h2 className="mt-1 text-[20px] font-extrabold text-[var(--ink-primary)]">
              Mesajları tek panelde toplar
            </h2>
            <p className="mt-2 text-[13px] font-medium leading-5 text-[var(--ink-secondary)]">
              Zimbirti yalnızca seçtiğin uygulamalardan gelen mesaj bildirimlerini
              bu panelde göstermek için bu izni ister. İşlem telefonunun içinde kalır.
            </p>
            <div className="mt-4 space-y-2">
              {[
                "Açılan Android ekranında Zimbirti uygulamasını bul.",
                "Anahtarı aç ve Android uyarısında izin ver.",
                "Yaklaşık birkaç saniye bekle, sonra geri dön.",
              ].map((step, index) => (
                <div key={step} className="flex gap-3 rounded-[14px] bg-[var(--subtle)] p-3">
                  <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-white text-[12px] font-black text-[#111318]">
                    {index + 1}
                  </span>
                  <p className="text-[13px] font-semibold leading-5 text-[var(--ink-primary)]">
                    {step}
                  </p>
                </div>
              ))}
            </div>
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => {
                  trackPermissionExperimentEvent(
                    permissionExperimentVariant,
                    "primer_dismissed",
                  );
                  setIsPermissionPrimerOpen(false);
                }}
                className="tap-target rounded-[var(--radius-btn)] bg-[var(--subtle)] px-3 text-[13px] font-extrabold text-[var(--ink-primary)] transition active:scale-[0.98]"
              >
                Sonra
              </button>
              <button
                type="button"
                onClick={continueFromPermissionPrimer}
                className="tap-target rounded-[var(--radius-btn)] bg-[var(--accent-bg)] px-3 text-[13px] font-extrabold text-[var(--accent-fg)] transition active:scale-[0.98]"
              >
                Devam et
              </button>
            </div>
          </div>
        </section>
      ) : null}

      {isBillingSheetOpen || isTrialExpired ? (
        <section className="fixed inset-0 z-50 mx-auto flex w-full max-w-[430px] flex-col justify-end bg-black/70 px-3 pb-3">

          <div className="sheet-up max-h-[88vh] overflow-y-auto rounded-[var(--radius-panel)] border border-[var(--border-strong)] bg-[var(--surface)] p-4">

            <div className="flex items-start justify-between gap-3">

              <div className="min-w-0">

                <p className="text-[11px] font-bold uppercase text-[var(--ink-muted)]">

                  Google Play aboneliği

                </p>

                <h2 className="mt-1 text-[20px] font-extrabold text-[var(--ink-primary)]">

                  Kullanıma devam et

                </h2>

                <p className="mt-1 text-[13px] font-medium leading-5 text-[var(--ink-secondary)]">

                  {isTrialExpired

                    ? "Mesaj panelini kullanmaya devam etmek için bir süre seç."

                    : "Kullanım süreni Google Play üzerinden yönet."}

                </p>

              </div>

              {!isTrialExpired ? (

                <button

                  type="button"

                  onClick={() => setIsBillingSheetOpen(false)}

                  className="tap-target flex w-11 shrink-0 items-center justify-center rounded-[var(--radius-btn)] bg-[var(--subtle)] text-[13px] font-extrabold text-[var(--ink-primary)] transition active:scale-[0.97]"

                  aria-label="Kapat"

                >

                  Kapat

                </button>

              ) : null}

            </div>



            <div className="mt-4 overflow-hidden rounded-[var(--radius-panel)] border border-[var(--border-soft)]">

              {billingPlans.map((plan) => (

                <button

                  key={plan.id}

                  type="button"

                  onClick={() => void purchasePlan(plan.id)}

                  disabled={billingBusyPlan !== null || (isBillingAvailable && plan.available === false)}

                  className="flex min-h-[64px] w-full items-center justify-between gap-3 border-b border-[var(--border-soft)] bg-[var(--card)] px-4 py-3 text-left transition last:border-b-0 active:bg-[var(--card-pressed)] disabled:opacity-45"

                >

                  <span className="min-w-0">

                    <span className="block text-[15px] font-extrabold text-[var(--ink-primary)]">

                      {plan.label}

                    </span>

                    <span className="mt-0.5 block text-[12px] font-medium text-[var(--ink-muted)]">

                      {plan.saving}

                    </span>

                  </span>

                  <span className="shrink-0 text-right">

                    <span className="block text-[17px] font-extrabold text-[var(--ink-primary)]">

                      {billingBusyPlan === plan.id ? "..." : plan.price}

                    </span>

                    <span className="mt-0.5 block text-[10px] font-bold uppercase text-[var(--ink-muted)]">

                      {plan.available === false ? "hazır değil" : "satın al"}

                    </span>

                  </span>

                </button>

              ))}

            </div>



            {billingMessage ? (

              <p className="mt-3 rounded-[var(--radius-btn)] bg-[var(--subtle)] px-3 py-2 text-[12px] font-medium leading-5 text-[var(--ink-secondary)]">

                {billingMessage}

              </p>

            ) : null}



            <button

              type="button"

              onClick={() => void restorePurchases()}

              disabled={billingBusyPlan !== null}

              className="tap-target mt-3 flex w-full items-center justify-center rounded-[var(--radius-btn)] border border-[var(--border-strong)] text-[13px] font-extrabold text-[var(--ink-primary)] transition active:bg-[var(--card-pressed)] disabled:opacity-45"

            >

              {billingBusyPlan === "restore" ? "Kontrol ediliyor..." : "Önceki aboneliği kontrol et"}

            </button>

          </div>

        </section>

      ) : null}



      <section className="singlepanel-screen relative z-10 mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden text-white">
        <header className="relative z-20 px-5 pb-3 pt-5">
          <div className="mb-4 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <img src="/singlepanel-logo.png" alt="" className="h-10 w-10 rounded-[12px] shadow-[0_0_18px_rgba(24,119,242,0.18)]" />
              <div className="brand-title text-[24px] font-black leading-none tracking-[-0.02em]">
                <span className="text-[#ff2e64]">Tek</span><span className="text-white">Panel</span>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between">
            <div className="min-w-0">
              <h1 className="screen-title text-[28px] font-black tracking-[-0.03em] text-white">
                {activeTab === "messages"
                  ? "Bildirim Merkezi"
                  : activeTab === "contacts"
                    ? "Kisiler"
                    : activeTab === "automation"
                      ? "Otomasyon"
                      : "Ayarlar"}
              </h1>
              <p className="mt-0.5 text-[13px] font-semibold leading-5 text-[#AAB7D4]">
                <span className="text-[#2563eb]">{attentionTotal} dikkat isteyen</span>{" "}
                <span className="text-[#64748b]">bildirim</span>
              </p>
            </div>
            <div className="flex gap-2 text-white">
              <button
                className="icon-button transition active:scale-95"
                onClick={() => setIsChannelPanelOpen((current) => !current)}
                aria-label="Kanallari ayarla"
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M4 6h16M7 12h10M10 18h4"/></svg>
              </button>
            </div>
          </div>

          {activeTab === "messages" ? (
          <>
          <Card className="mt-4 border-blue-200/70 bg-blue-50/70 py-3 shadow-sm">
            <CardHeader className="px-3">
              <CardTitle className="text-[16px] font-black leading-5 text-slate-950">
                {unreadTotal} bildirim · {attentionTotal} onemli
              </CardTitle>
              <CardDescription className="text-[12px] font-semibold leading-4">
                Aksiyon ve yanit bekleyenler one alindi.
              </CardDescription>
              <CardAction>
                <Badge variant="secondary">{responseDebtConversations.length} borc</Badge>
              </CardAction>
            </CardHeader>
            <CardContent className="px-3">
              <Button
                type="button"
                onClick={() => setIsDayDigestOpen((current) => !current)}
                variant="outline"
                size="sm"
                className="h-8 w-full"
              >
                Gun ozeti
              </Button>

            {isDayDigestOpen ? (
              <Card size="sm" className="mt-2 bg-background">
                <CardHeader>
                  <CardTitle className="text-[12px] font-black">Akilli ozet</CardTitle>
                  <CardDescription className="text-[12px] font-semibold leading-5">
                  {digestPreview}
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <p className="text-[11px] font-semibold leading-4 text-muted-foreground">
                  Bu surum cihaz icinde kural onerisi yapar; Android seviyesinde susturma daha sonra eklenecek.
                  </p>
                </CardContent>
              </Card>
            ) : null}
            </CardContent>
          </Card>

          <div className="no-scrollbar mt-3 flex gap-2 overflow-x-auto pb-1">
            {inboxViewOptions.map((view) => {
              const selected = selectedInboxView === view;

              return (
                <Button
                  key={view}
                  type="button"
                  onClick={() => setSelectedInboxView(view)}
                  variant={selected ? "default" : "secondary"}
                  size="sm"
                  className="h-8 shrink-0 gap-1.5 rounded-full px-3 text-[12px]"
                >
                  <span>{inboxViewLabels[view]}</span>
                  <span>{smartViewCounts[view]}</span>
                </Button>
              );
            })}
          </div>
          </>
          ) : null}
        </header>



        <div className="relative z-20 flex-1 overflow-y-auto px-5 pb-28 pt-2">
          {activeTab === "automation" ? (
            <div className="space-y-3">
              <section className="message-card p-4">
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <h2 className="text-[20px] font-black text-white">Akilli kurallar</h2>
                    <p className="mt-1 text-[13px] font-semibold leading-5 text-[#B9C4DC]">
                      Etiket ve oncelik cihaz icinde otomatik onerilir.
                    </p>
                  </div>
                  <span className="rounded-full bg-[#22C55E]/20 px-3 py-1 text-[12px] font-black text-[#B8FFD1]">
                    Aktif
                  </span>
                </div>
              </section>

              {automationRules.map((rule) => (
                <section key={rule.title} className="automation-row">
                  <span className="automation-icon">
                    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M13 2 4 14h7l-1 8 10-13h-7l1-7Z" />
                    </svg>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[16px] font-black text-white">{rule.title}</span>
                    <span className="mt-1 block text-[12px] font-semibold leading-5 text-[#B9C4DC]">
                      {rule.description}
                    </span>
                  </span>
                  <span className="rule-switch" data-on={rule.active}>
                    <span />
                  </span>
                </section>
              ))}

              <section className="message-card p-4">
                <h3 className="text-[17px] font-black text-white">SLA mantigi</h3>
                <p className="mt-2 text-[13px] font-semibold leading-5 text-[#B9C4DC]">
                  30 dakikayi gecen isler riskli, acil isler ise ilk dakikadan one cikar.
                </p>
              </section>
            </div>
          ) : activeTab === "settings" ? (
            <div className="space-y-3">
              <button
                type="button"
                onClick={() => setIsChannelPanelOpen(true)}
                className="message-card flex min-h-[86px] w-full items-center justify-between px-4 py-3 text-left transition active:scale-[0.99]"
              >
                <span>
                  <span className="block text-[20px] font-black text-white">Kanalları ayarla</span>
                  <span className="mt-1 block text-[15px] font-medium text-[#B9C4DC]">
                    {enabledChannelCount} açık / {channels.length} kaynak
                  </span>
                </span>
                <span className="channel-chevron">›</span>
              </button>

              <button
                type="button"
                onClick={requestNotificationAccess}
                className="message-card flex min-h-[86px] w-full items-center justify-between px-4 py-3 text-left transition active:scale-[0.99]"
              >
                <span>
                  <span className="block text-[20px] font-black text-white">Bildirim erişimi</span>
                  <span className="mt-1 block text-[15px] font-medium text-[#B9C4DC]">
                    {isNotificationAccessEnabled ? "Açık" : "Mesajların düşmesi için aç"}
                  </span>
                </span>
                <span className={`rounded-full px-3 py-1 text-[12px] font-bold ${isNotificationAccessEnabled ? "bg-[#22C55E] text-white" : "bg-white text-[#111318]"}`}>
                  {isNotificationAccessEnabled ? "Bağlı" : "Aç"}
                </span>
              </button>

              <button
                type="button"
                onClick={clearAllMessages}
                className="message-card flex min-h-[72px] w-full items-center justify-between px-4 py-3 text-left transition active:scale-[0.99]"
                aria-label="Ekrani temizle"
              >
                <span>
                  <span className="block text-[18px] font-black text-white">Ekrani temizle</span>
                  <span className="mt-1 block text-[13px] font-medium text-[#B9C4DC]">
                    Yakalanan bildirim listesini sifirla
                  </span>
                </span>
                <span className="rounded-full bg-secondary px-3 py-1 text-[12px] font-bold text-secondary-foreground">
                  Temizle
                </span>
              </button>

              <section className="message-card space-y-3 p-4">
                <div>
                  <h2 className="text-[20px] font-black text-white">Akilli digest</h2>
                  <p className="mt-1 text-[13px] font-semibold leading-5 text-[#B9C4DC]">
                    Dusuk oncelikli bildirimleri uygulama icinde ozet kutusuna toplar.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(["smart", "hourly", "off"] as DigestMode[]).map((mode) => (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setDigestMode(mode)}
                      className={`detail-chip ${digestMode === mode ? "is-on" : ""}`}
                    >
                      {digestModeLabels[mode]}
                    </button>
                  ))}
                </div>
              </section>

              <section className="message-card space-y-3 p-4">
                <div>
                  <h2 className="text-[20px] font-black text-white">Kesinti butcesi</h2>
                  <p className="mt-1 text-[13px] font-semibold leading-5 text-[#B9C4DC]">
                    Simdilik yerel oncelik kuralidir; Android seviyesinde susturma sonraki surum isi.
                  </p>
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(["tight", "normal", "open"] as InterruptBudget[]).map((budget) => (
                    <button
                      key={budget}
                      type="button"
                      onClick={() => setInterruptBudget(budget)}
                      className={`detail-chip ${interruptBudget === budget ? "is-on" : ""}`}
                    >
                      {interruptBudgetLabels[budget]}
                    </button>
                  ))}
                </div>
              </section>

              <button
                type="button"
                onClick={() => setIsBillingSheetOpen(true)}
                className="message-card flex min-h-[86px] w-full items-center justify-between px-4 py-3 text-left transition active:scale-[0.99]"
              >
                <span>
                  <span className="block text-[20px] font-black text-white">Hesap durumu</span>
                  <span className="mt-1 block text-[15px] font-medium text-[#B9C4DC]">
                    Kullanım ve abonelik bilgilerini yönet
                  </span>
                </span>
                <span className="rounded-full bg-white px-3 py-1 text-[12px] font-bold text-[#111318]">
                  Yönet
                </span>
              </button>
            </div>
          ) : activeTab === "contacts" ? (
            conversations.length === 0 ? (
              <div className="message-card flex min-h-[360px] flex-col items-center justify-center px-6 py-10 text-center">
                <div className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-white/8 text-white">
                  <svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path d="M16 11a4 4 0 1 0-8 0"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>
                </div>
                <h2 className="mt-5 text-[18px] font-semibold text-white">Kişi yok</h2>
                <p className="mt-2 max-w-[260px] text-[14px] leading-5 text-[#9CA3AF]">
                  Mesaj geldikçe kişiler otomatik oluşur.
                </p>
              </div>
            ) : (
              <div className="flex flex-col gap-3">
                {conversations.map((conversation) => {
                  const theme = sourceThemeFor(conversation.sourceApp);
                  const icon = brandIconFor(conversation.sourceApp, conversation.sourcePackage);
                  const signal = localSignalFor(conversation.latestMessage);
                  const hasDebt = signal.state === "action" || signal.state === "waiting";

                  return (
                    <button
                      key={conversation.id}
                      type="button"
                      onClick={() => {
                        setActiveTab("messages");
                        setSelectedConversationId(conversation.id);
                      }}
                      className="message-card flex items-center gap-4 p-4 text-left transition active:scale-[0.99]"
                    >
                      <div className={`flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full text-white ${theme.accentClass}`}>
                        <BrandIcon className="h-9 w-9" icon={icon} label={theme.label} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[20px] font-black tracking-[-0.02em] text-white">{conversation.senderName}</div>
                        <div className="mt-0.5 truncate text-[15px] font-medium text-[#B9C4DC]">
                          {conversation.unreadCount} mesaj · {sourceDisplayLabel(conversation.sourceApp)}
                        </div>
                        <div className="mt-2 flex min-w-0 gap-1 overflow-hidden">
                          <span className={`command-badge is-${signal.state}`}>{commandStateLabels[signal.state]}</span>
                          {hasDebt ? <span className="debt-mini">Cevap borcu</span> : null}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )
          ) : visibleConversations.length === 0 ? (
            <div className="space-y-3">
              <div className="message-card flex min-h-[300px] flex-col items-center justify-center px-6 py-9 text-center">
              <div className="flex h-[62px] w-[62px] items-center justify-center rounded-full bg-white/8 text-white">
                <BrandIcon className="h-8 w-8" icon={siGooglemessages} label="MSG" />
              </div>
              <h2 className="mt-5 text-[18px] font-semibold text-white">Okunmamış mesaj yok</h2>
              <p className="mt-2 max-w-[260px] text-[14px] leading-5 text-[#9CA3AF]">
                Yeni müşteri mesajları geldiğinde burada görünür.
              </p>
              </div>

              {!isNotificationAccessEnabled ? (
                <button
                  type="button"
                  onClick={requestNotificationAccess}
                  className="message-card tap-target w-full px-5 py-4 text-left text-white transition active:scale-[0.99]"
                >
                  <span className="block text-[17px] font-black">Bildirim erişimini aç</span>
                  <span className="mt-1 block text-[13px] font-semibold leading-5 text-white/70">
                    Android izin ekranına git.
                  </span>
                </button>
              ) : null}
            </div>
          ) : (
            <div className="flex flex-col gap-2">
              {visibleConversations.map((conversation) => {
                const message = conversation.latestMessage;
                const theme = sourceThemeFor(conversation.sourceApp);
                const icon = brandIconFor(conversation.sourceApp, conversation.sourcePackage);
                const signal = localSignalFor(message);
                return (
                  <Card
                    key={conversation.id}
                    onClick={() => setSelectedConversationId(conversation.id)}
                    data-source={conversation.sourceApp}
                    className="platform-card relative cursor-pointer p-3 transition active:scale-[0.99]"
                  >
                    <CardContent className="flex items-center gap-2.5 px-0">
                    <Avatar className={`size-10 shrink-0 text-white ${theme.accentClass}`}>
                      <AvatarFallback className={`text-white ${theme.accentClass}`}>
                        <BrandIcon className="h-5 w-5" icon={icon} label={theme.label} />
                      </AvatarFallback>
                    </Avatar>

                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <h2 className="truncate text-[14px] font-black text-white">
                          {message.senderName}
                        </h2>
                        <span className="shrink-0 text-[11px] font-bold text-[#B9C4DC]">
                          {formatDateTime(message.receivedAt)}
                        </span>
                      </div>

                      <div className="mt-0.5 flex items-center justify-between gap-2">
                        <p className="line-clamp-2 min-w-0 text-[13px] font-semibold leading-4 text-[#B9C4DC]">
                          {message.messageText}
                        </p>

                      </div>

                      <div className="mt-1.5 flex min-w-0 items-center gap-1.5 overflow-hidden">
                        <Badge variant={signal.state === "now" ? "destructive" : "secondary"}>
                          {commandStateLabels[signal.state]}
                        </Badge>
                        {message.isPinned ? (
                          <Badge variant="outline">Yildizli</Badge>
                        ) : null}
                        {conversation.unreadCount > 1 ? (
                          <span className="compact-meta truncate">
                            {conversation.unreadCount} bildirim
                          </span>
                        ) : null}
                      </div>

                      <div className="sr-only">
                        <span className="work-badge">{message.assignee}</span>
                        <span className="work-badge">{responseAgeLabel(message.receivedAt)}</span>
                        <button
                          type="button"
                          onClick={(event) => {
                            event.stopPropagation();
                            markConversationAsRead(conversation);
                          }}
                        >
                          Okundu
                        </button>
                      </div>
                    </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>

        <nav className="bottom-nav absolute inset-x-0 bottom-0 z-30 mx-auto w-full max-w-[430px] px-5 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
          <div className="grid grid-cols-4 gap-2">
            {([
              ["messages", "Mesajlar", "M5 12h14M5 7h14M5 17h8"],
              ["contacts", "Kişiler", "M16 11a4 4 0 1 0-8 0M4 21a8 8 0 0 1 16 0"],
              ["automation", "Otomasyon", "M13 2 4 14h7l-1 8 10-13h-7l1-7Z"],
              ["settings", "Ayarlar", "M12 3v3M12 18v3M4.9 4.9 7.1 7.1m7.1 7.1-7.1-7.1M3 12h3m12 0h3"],
            ] as const).map(([tab, label, path]) => {
              const selected = activeTab === tab;

              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => {
                    setActiveTab(tab);
                    setSelectedConversationId(null);
                  }}
                  className={`bottom-nav-item flex h-[54px] flex-col items-center justify-center gap-1 rounded-[14px] text-[11px] font-bold transition ${
                    selected ? "is-selected" : "text-[#9CA3AF]"
                  }`}
                >
                  <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
                    <path d={path} />
                  </svg>
                  {label}
                </button>
              );
            })}
          </div>
        </nav>

        {selectedConversation ? (
          <section className="singlepanel-screen absolute inset-0 z-40 flex flex-col">
            <header className="flex items-center gap-3 px-5 pb-4 pt-8">
              <button
                type="button"
                onClick={() => setSelectedConversationId(null)}
                className="flex h-11 w-11 items-center justify-center rounded-[12px] bg-white/10 text-white"
                aria-label="Geri"
              >
                <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4"><path d="M15 18l-6-6 6-6"/></svg>
              </button>
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[20px] font-bold text-white">{selectedConversation.senderName}</h2>
                <p className="text-[13px] text-[#9CA3AF]">
                  {sourceDisplayLabel(selectedConversation.sourceApp)} · {selectedConversation.unreadCount} mesaj
                </p>
              </div>
              <button
                type="button"
                onClick={() => markConversationAsRead(selectedConversation)}
                className="rounded-[10px] bg-white px-3 py-2 text-[12px] font-bold text-[#111318]"
              >
                Okundu
              </button>
            </header>

            <div className="flex-1 space-y-3 overflow-y-auto px-5 pb-6">
              <section className="message-card space-y-3 p-4">
                <div className="grid grid-cols-3 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      updateConversationMessages(selectedConversation, {
                        isPinned: !selectedConversation.latestMessage.isPinned,
                      })
                    }
                    className={`detail-chip ${selectedConversation.latestMessage.isPinned ? "is-on" : ""}`}
                  >
                    {selectedConversation.latestMessage.isPinned ? "Yildizli" : "Yildizla"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConversationMessages(selectedConversation, {
                        commandState: "waiting",
                        snoozedUntil: isFutureSnooze(selectedConversation.latestMessage, now)
                          ? undefined
                          : dateAfterDaysISO(1),
                        status: "follow_up",
                      })
                    }
                    className={`detail-chip ${isFutureSnooze(selectedConversation.latestMessage, now) ? "is-on" : ""}`}
                  >
                    {isFutureSnooze(selectedConversation.latestMessage, now) ? "Uyandir" : "Ertele"}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      updateConversationMessages(selectedConversation, {
                        archivedAt: selectedConversation.latestMessage.archivedAt
                          ? undefined
                          : new Date().toISOString(),
                        status: selectedConversation.latestMessage.archivedAt ? "new" : "closed",
                      })
                    }
                    className={`detail-chip ${selectedConversation.latestMessage.archivedAt ? "is-on" : ""}`}
                  >
                    {selectedConversation.latestMessage.archivedAt ? "Cikar" : "Arsiv"}
                  </button>
                </div>

                <div className="flex flex-wrap gap-2">
                  {assigneeOptions.map((assignee) => (
                    <button
                      key={assignee}
                      type="button"
                      onClick={() => updateConversationMessages(selectedConversation, { assignee })}
                      className={`detail-chip ${selectedConversation.latestMessage.assignee === assignee ? "is-on" : ""}`}
                    >
                      {assignee}
                    </button>
                  ))}
                </div>

                <section className="reason-panel">
                  <div className="text-[11px] font-black uppercase text-[#9CA3AF]">Neden?</div>
                  <p className="mt-1 text-[13px] font-semibold leading-5 text-white">
                    {commandStateLongLabels[localSignalFor(selectedConversation.latestMessage).state]} · {localSignalFor(selectedConversation.latestMessage).reason}
                  </p>
                </section>

                <div>
                  <span className="mb-2 block text-[11px] font-black uppercase text-[#9CA3AF]">Komut durumu</span>
                  <div className="flex flex-wrap gap-2">
                    {(["now", "action", "waiting", "later", "fyi"] as CommandState[]).map((state) => (
                      <button
                        key={state}
                        type="button"
                        onClick={() => updateConversationMessages(selectedConversation, { commandState: state })}
                        className={`detail-chip ${localSignalFor(selectedConversation.latestMessage).state === state ? "is-on" : ""}`}
                      >
                        {commandStateLabels[state]}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-wrap gap-2">
                  {(["new", "follow_up", "replied", "closed"] as MessageStatus[]).map((status) => (
                    <button
                      key={status}
                      type="button"
                      onClick={() => updateConversationMessages(selectedConversation, { status })}
                      className={`detail-chip ${selectedConversation.latestMessage.status === status ? "is-on" : ""}`}
                    >
                      {statusLabels[status]}
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-3 gap-2">
                  {(["low", "medium", "high"] as Priority[]).map((priority) => (
                    <button
                      key={priority}
                      type="button"
                      onClick={() => updateConversationMessages(selectedConversation, { priority })}
                      className={`detail-chip ${selectedConversation.latestMessage.priority === priority ? "is-on" : ""} ${priority === "high" ? "is-hot" : ""}`}
                    >
                      {priorityLabels[priority]}
                    </button>
                  ))}
                </div>

                <div>
                  <span className="mb-2 block text-[11px] font-black uppercase text-[#9CA3AF]">Etiketler</span>
                  <div className="flex flex-wrap gap-2">
                    {tagOptions.map((tag) => {
                      const isSelected = selectedConversation.latestMessage.tags.includes(tag);
                      const nextTags = isSelected
                        ? selectedConversation.latestMessage.tags.filter((item) => item !== tag)
                        : [...selectedConversation.latestMessage.tags, tag].slice(0, 4);

                      return (
                        <button
                          key={tag}
                          type="button"
                          onClick={() => updateConversationMessages(selectedConversation, { tags: nextTags })}
                          className={`detail-chip ${isSelected ? "is-on" : ""}`}
                        >
                          {tag}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-black uppercase text-[#9CA3AF]">Takip tarihi</span>
                  <input
                    type="date"
                    value={selectedConversation.latestMessage.followUpDate}
                    onChange={(event) =>
                      updateConversationMessages(selectedConversation, {
                        followUpDate: safeDateOnly(event.target.value),
                        commandState: "waiting",
                        status: "follow_up",
                      })
                    }
                    className="detail-input"
                  />
                </label>

                <label className="block">
                  <span className="mb-1 block text-[11px] font-black uppercase text-[#9CA3AF]">Ic not</span>
                  <textarea
                    value={selectedConversation.latestMessage.notes}
                    onChange={(event) =>
                      updateConversationMessages(selectedConversation, {
                        notes: event.target.value,
                      })
                    }
                    placeholder="Musteriye gitmez. Kendi takip notun."
                    className="detail-input min-h-[72px] resize-none"
                  />
                </label>
              </section>

              <section className="message-card p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-[15px] font-black text-white">Hazir cevaplar</h3>
                  <span className="text-[11px] font-bold text-[#9CA3AF]">Kopyala</span>
                </div>
                <div className="grid gap-2">
                  {quickReplyTemplates.map((template) => (
                    <button
                      key={template}
                      type="button"
                      onClick={() => void copyReplyTemplate(template)}
                      className="quick-reply"
                    >
                      {template}
                    </button>
                  ))}
                </div>
              </section>

              <section className="message-card p-4">
                <div className="mb-3 flex items-center justify-between gap-3">
                  <h3 className="text-[15px] font-black text-white">Islem gecmisi</h3>
                  <span className="text-[11px] font-bold text-[#9CA3AF]">Cihaz ici</span>
                </div>
                <div className="space-y-2">
                  {(selectedConversation.latestMessage.auditTrail.length > 0
                    ? selectedConversation.latestMessage.auditTrail
                    : ["Henuz islem kaydi yok."]).map((entry) => (
                    <div key={entry} className="audit-row">
                      {entry}
                    </div>
                  ))}
                </div>
              </section>

              {selectedConversation.messages
                .slice()
                .reverse()
                .map((message) => (
                  <article key={message.id} className="message-card p-4">
                    <div className="mb-2 text-[12px] font-semibold text-[#9CA3AF]">
                      {formatDateTime(message.receivedAt)}
                    </div>
                    <p className="whitespace-pre-wrap text-[15px] leading-6 text-white">
                      {message.messageText}
                    </p>
                  </article>
                ))}
            </div>
          </section>
        ) : null}

      </section>

    </main>

  );

}
