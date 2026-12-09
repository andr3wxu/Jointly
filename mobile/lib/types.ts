import type { GroupColor } from '@/lib/theme';

export type Tone = 'lilac' | 'green' | 'blue' | 'gold';
export type User = { id: string; name: string; initial?: string; tone?: Tone; defaultCardId?: string | null };
export type Rules = {
  transactionLimitCents: number;
  dailyMemberLimitCents: number;
  dailyWalletLimitCents: number;
  approvalThresholdCents: number | null;
  allowedCategories: string[];
};
export type Member = User & { contributedCents: number; role: string };
export type Group = {
  id: string; name: string; kind: 'trip' | 'home' | 'everyday'; color: GroupColor; currency: string; timezone: string;
  ownerId: string; ownerName: string; members: Member[]; balanceCents: number; contributedCents: number;
  spentCents: number; rules: Rules; canManage: boolean; myCardId: string; pendingCount: number;
};
export type Card = {
  id: string; userId: string; groupId: string; last4: string; status: 'active' | 'inactive'; ownerName: string;
  groupName: string; kind: Group['kind']; color: GroupColor; balanceCents: number; isDefault: boolean; spentTodayCents: number; availableTodayCents: number;
};
export type Correction = {
  toGroupId: string; toGroupName?: string; requestedBy: string; requestedByName?: string; requestedAt: string;
  status: 'pending' | 'approved' | 'declined'; decidedBy?: string; decidedByName?: string; decidedAt?: string; reason?: string;
};
export type MovedFrom = { groupId: string; groupName?: string; approvedBy: string; approvedByName?: string; approvedAt: string };
export type Payment = {
  id: string; groupId: string; groupName?: string; userId: string | null; merchant: string; amountCents: number; category: string;
  status: 'captured' | 'requires_approval' | 'declined'; reason?: string | null; createdAt: string; memberName?: string;
  source?: 'card' | 'manual'; correction?: Correction; movedFrom?: MovedFrom; canFlag?: boolean;
};
export type Contribution = { id: string; groupId: string; userId: string; amountCents: number; createdAt: string; memberName?: string };
export type AppData = { user: User; groups: Group[]; cards: Card[]; payments: Payment[]; contributions: Contribution[]; contacts: User[] };
export type AppConfig = { checkoutReady?: boolean; browserDemo?: boolean; stripeConfigured?: boolean };
