import { useMemo, useState } from 'react';
import {
  Award,
  ChevronDown,
  ChevronUp,
  Gift,
  History,
  Mail,
  Minus,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Wrench,
} from 'lucide-react';
import type { LoyaltyMember } from '../../types/booking';
import {
  filterLoyaltyMembers,
  LOYALTY_STAMPS_PER_REWARD,
} from '../../utils/loyaltyLogic';

interface OwnerLoyaltyTabProps {
  members: LoyaltyMember[];
  onManualAdjustStamps: (member: LoyaltyMember, delta: 1 | -1) => Promise<void>;
  onManualRedeemReward: (member: LoyaltyMember) => Promise<void>;
  onRequestEditMember: (member: LoyaltyMember) => void;
  onRequestDeleteMember: (member: LoyaltyMember) => void;
}

export function OwnerLoyaltyTab({
  members,
  onManualAdjustStamps,
  onManualRedeemReward,
  onRequestEditMember,
  onRequestDeleteMember,
}: OwnerLoyaltyTabProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [expandedHistoryUid, setExpandedHistoryUid] = useState<string | null>(null);

  const filtered = useMemo(
    () => filterLoyaltyMembers(members, searchQuery),
    [members, searchQuery]
  );

  const totals = useMemo(() => {
    let totalBankedRewards = 0;
    let totalLifetimeServices = 0;
    for (const m of members) {
      totalBankedRewards += m.availableRewards || 0;
      totalLifetimeServices += m.lifetimeServices || 0;
    }
    return {
      totalMembers: members.length,
      totalBankedRewards,
      totalLifetimeServices,
    };
  }, [members]);

  const handleAdjust = async (member: LoyaltyMember, delta: 1 | -1) => {
    setBusyUid(member.uid);
    try {
      await onManualAdjustStamps(member, delta);
    } finally {
      setBusyUid(null);
    }
  };

  const handleRedeem = async (member: LoyaltyMember) => {
    setBusyUid(member.uid);
    try {
      await onManualRedeemReward(member);
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <section aria-label="Driveway Rewards Loyalty Members" className="tab-panel-active space-y-6">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white rounded-2xl p-5 chrome-border border-l-4 border-l-navy">
          <p className="text-xs font-bold text-slate-500">Total Loyalty Members</p>
          <p className="font-slab text-3xl font-black text-navy mt-1 tabular-nums">
            {totals.totalMembers}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Enrolled in Driveway Rewards</p>
        </div>

        <div className="bg-white rounded-2xl p-5 chrome-border border-l-4 border-l-amber-500">
          <p className="text-xs font-bold text-slate-500">Unlocked $35 Rewards Banked</p>
          <p className="font-slab text-3xl font-black text-amber-700 mt-1 tabular-nums">
            {totals.totalBankedRewards}
          </p>
          <p className="text-[11px] text-slate-500 mt-0.5">Ready for customers to redeem</p>
        </div>

        <div className="bg-navy text-white rounded-2xl p-5 shadow-md border border-slate-700">
          <p className="text-xs font-bold text-chrome">Lifetime Stamped Oil Changes</p>
          <p className="font-slab text-3xl font-black text-white mt-1 tabular-nums">
            {totals.totalLifetimeServices}
          </p>
          <p className="text-[11px] text-chrome mt-0.5">Completed visits awarded</p>
        </div>
      </div>

      {/* Search Bar */}
      <div className="bg-white rounded-2xl p-4 chrome-border flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-slab text-lg font-extrabold text-navy">
            Driveway Rewards Member Directory
          </h2>
          <p className="text-xs text-slate-500">
            Search members by name, email, phone, or referral code and manually adjust stamps or
            rewards.
          </p>
        </div>

        <div className="relative w-full sm:w-80 shrink-0">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search name, email, phone, or code..."
            className="w-full pl-9 pr-3 py-2 bg-offwhite border border-slate-300 rounded-xl text-sm text-navy placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-navy"
          />
        </div>
      </div>

      {/* Members List */}
      {filtered.length === 0 ? (
        <div className="bg-white rounded-2xl p-10 text-center chrome-border space-y-2">
          <Award className="w-10 h-10 text-slate-300 mx-auto" aria-hidden="true" />
          <p className="font-slab text-xl font-extrabold text-navy">
            {members.length === 0 ? 'No Loyalty Members Yet' : 'No Members Match Your Search'}
          </p>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            {members.length === 0
              ? 'When customers sign up via "Loyalty Sign In" on your customer site, their profiles, referral codes, and stamp cards will appear here.'
              : 'Try a different name, phone number, email, or referral code.'}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((member) => {
            const isBusy = busyUid === member.uid;
            const historyOpen = expandedHistoryUid === member.uid;
            const filledStamps = Math.max(0, Math.min(LOYALTY_STAMPS_PER_REWARD, member.stamps));

            return (
              <article
                key={member.uid}
                data-testid={`owner-loyalty-member-${member.referralCode}`}
                className="bg-white rounded-2xl chrome-border overflow-hidden"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Identity & Contact */}
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-slab text-lg font-extrabold text-navy">
                        {member.name || `${member.firstName} ${member.lastName}`.trim()}
                      </h3>
                      <span className="font-mono text-xs font-black px-2.5 py-1 rounded-md bg-navy text-white tracking-wider">
                        Code: {member.referralCode}
                      </span>
                      {member.availableRewards > 0 && (
                        <span className="text-xs font-extrabold px-2.5 py-1 rounded-md bg-amber-100 text-amber-900 border border-amber-300 inline-flex items-center gap-1">
                          <Gift className="w-3.5 h-3.5 text-amber-700" aria-hidden="true" />
                          <span>
                            {member.availableRewards}× $35 Reward Ready
                          </span>
                        </span>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600">
                      {member.email && (
                        <span className="inline-flex items-center gap-1">
                          <Mail className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                          <span>{member.email}</span>
                        </span>
                      )}
                      {member.phone && (
                        <span className="inline-flex items-center gap-1 tabular-nums">
                          <Phone className="w-3.5 h-3.5 text-crimson" aria-hidden="true" />
                          <span>{member.phone}</span>
                        </span>
                      )}
                      <span className="font-semibold text-navy tabular-nums">
                        Lifetime Services: {member.lifetimeServices}
                      </span>
                    </div>

                    {/* Visual Mini 4-Stamp Progress */}
                    <div className="flex items-center gap-2 pt-1.5">
                      <div className="flex items-center gap-1.5">
                        {[1, 2, 3, 4].map((slot) => (
                          <span
                            key={slot}
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-[11px] font-black border ${
                              filledStamps >= slot
                                ? 'bg-crimson text-white border-crimson'
                                : 'bg-offwhite text-slate-400 border-slate-300 border-dashed'
                            }`}
                          >
                            {filledStamps >= slot ? (
                              <Wrench className="w-3.5 h-3.5" aria-hidden="true" />
                            ) : (
                              slot
                            )}
                          </span>
                        ))}
                      </div>
                      <span className="text-xs font-bold text-slate-700 tabular-nums">
                        {filledStamps} / {LOYALTY_STAMPS_PER_REWARD} stamps
                      </span>
                    </div>
                  </div>

                  {/* Owner Manual Stamp & Reward Controls */}
                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleAdjust(member, 1)}
                      aria-label={`Add 1 stamp to ${member.name}`}
                      className="inline-flex items-center gap-1.5 bg-crimson hover:bg-crimson-dark disabled:opacity-60 text-white font-extrabold text-xs px-3.5 py-2.5 rounded-xl shadow-sm transition-colors"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>+1 Stamp</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || member.stamps <= 0}
                      onClick={() => void handleAdjust(member, -1)}
                      aria-label={`Remove 1 stamp from ${member.name}`}
                      className="inline-flex items-center gap-1.5 bg-slate-100 hover:bg-slate-200 disabled:opacity-40 text-navy font-bold text-xs px-3 py-2.5 rounded-xl border border-slate-300 transition-colors"
                    >
                      <Minus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>-1 Stamp</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy || member.availableRewards <= 0}
                      onClick={() => void handleRedeem(member)}
                      aria-label={`Redeem 1 reward for ${member.name}`}
                      className="inline-flex items-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-40 text-white font-bold text-xs px-3.5 py-2.5 rounded-xl transition-colors"
                    >
                      <Gift className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Redeem $35 Reward</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedHistoryUid(historyOpen ? null : member.uid)
                      }
                      aria-expanded={historyOpen}
                      className="inline-flex items-center gap-1 bg-white hover:bg-slate-50 text-slate-600 border border-slate-300 font-semibold text-xs px-3 py-2.5 rounded-xl transition-colors"
                    >
                      <History className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>History ({member.history.length})</span>
                      {historyOpen ? (
                        <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestEditMember(member)}
                      aria-label={`Edit ${member.name}`}
                      data-testid={`edit-loyalty-member-${member.referralCode}`}
                      className="inline-flex items-center gap-1.5 bg-white hover:bg-navy hover:text-white disabled:opacity-50 text-navy border border-slate-300 font-bold text-xs px-3 py-2.5 rounded-xl transition-colors"
                    >
                      <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Edit</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => onRequestDeleteMember(member)}
                      aria-label={`Delete ${member.name}`}
                      data-testid={`delete-loyalty-member-${member.referralCode}`}
                      className="inline-flex items-center gap-1.5 bg-white hover:bg-red-50 hover:border-red-300 hover:text-crimson disabled:opacity-50 text-slate-600 border border-slate-300 font-bold text-xs px-3 py-2.5 rounded-xl transition-colors"
                    >
                      <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Delete</span>
                    </button>
                  </div>
                </div>

                {/* Expandable Member Activity History */}
                {historyOpen && (
                  <div className="bg-offwhite border-t border-slate-200 px-5 py-4">
                    {member.history.length === 0 ? (
                      <p className="text-xs text-slate-500">No stamp or reward history yet.</p>
                    ) : (
                      <ul className="divide-y divide-slate-200/80 text-xs">
                        {member.history.map((h) => (
                          <li
                            key={h.id}
                            className="py-2 flex items-center justify-between gap-3"
                          >
                            <div>
                              <span className="font-bold text-navy">{h.note}</span>
                              <span className="text-slate-500 ml-2 tabular-nums">{h.date}</span>
                            </div>
                            <span className="font-extrabold text-slate-700 shrink-0 tabular-nums">
                              {h.deltaRewards > 0
                                ? `+${h.deltaRewards} Reward`
                                : h.deltaRewards < 0
                                  ? `${h.deltaRewards} Reward`
                                  : h.deltaStamps >= 0
                                    ? `+${h.deltaStamps} Stamp`
                                    : `${h.deltaStamps} Stamp`}
                            </span>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
