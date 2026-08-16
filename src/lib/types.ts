export type RevenueChannel = {
  id: number;
  name: string;
  slug: string;
  color: string;
  tracksGuests: boolean;
  tracksOrders: boolean;
  tracksEventCount: boolean;
  tracksDiscount: boolean;
  tracksTables: boolean;
  sortOrder: number;
  active: boolean;
  createdAt: string;
};

export type DailyEntry = {
  id: number;
  date: string; // YYYY-MM-DD
  channelId: number;
  guests: number | null;
  orders: number | null;
  eventCount: number | null;
  tables: number | null;
  revenueGross: number | null;
  revenueNet: number;
  discount: number | null;
  notes: string | null;
};

export type MonthlyTarget = {
  id: number;
  year: number;
  month: number;
  channelId: number;
  targetAmount: number;
};
