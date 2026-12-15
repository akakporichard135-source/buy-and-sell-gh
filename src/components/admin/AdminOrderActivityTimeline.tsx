import { Clock, Eye, Lock } from "lucide-react";
import type { OrderActivityEvent } from "../../types/order";

interface AdminOrderActivityTimelineProps {
  events: OrderActivityEvent[];
  createdAt: string;
}

export function AdminOrderActivityTimeline({ events, createdAt }: AdminOrderActivityTimelineProps) {
  return (
    <div className="admin-card space-y-3" data-testid="admin-order-activity-timeline">
      <div className="flex items-center justify-between pb-3 border-b border-slate-100">
        <h3 className="font-bold text-slate-900 text-sm flex items-center gap-2">
          <Clock size={17} className="text-[#c59f27]" />
          <span>Order Activity Timeline ({events.length})</span>
        </h3>
        <span className="text-[0.72rem] text-slate-400">Chronological audit record</span>
      </div>

      {events.length === 0 ? (
        <div className="text-xs text-slate-500 py-2">
          Order created on {new Date(createdAt).toLocaleString("en-GH")}. Status, payment, trade-in, and rider updates will be logged here automatically.
        </div>
      ) : (
        <ol className="space-y-0">
          {events.map((ev, idx) => (
            <li
              key={ev.id || idx}
              className="relative pl-6 pb-4 last:pb-0 border-l-2 border-slate-200 last:border-l-transparent"
            >
              <span
                className={`absolute -left-[6px] top-1 w-2.5 h-2.5 rounded-full ring-2 ring-white ${
                  ev.visibleToCustomer ? "bg-[#d4af37]" : "bg-slate-400"
                }`}
              />
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="text-xs font-bold text-slate-900">{ev.title}</span>
                  <span
                    className={`inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[0.65rem] font-bold ${
                      ev.visibleToCustomer
                        ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                        : "bg-slate-100 text-slate-600 border border-slate-200"
                    }`}
                  >
                    {ev.visibleToCustomer ? <Eye size={10} /> : <Lock size={10} />}
                    {ev.visibleToCustomer ? "Customer Visible" : "Internal Only"}
                  </span>
                </div>
                <span className="text-[0.72rem] text-slate-400">
                  {new Date(ev.createdAt).toLocaleString("en-GH", {
                    dateStyle: "medium",
                    timeStyle: "short",
                  })}
                </span>
              </div>
              {ev.description && (
                <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">{ev.description}</p>
              )}
              {ev.actorName && (
                <div className="text-[0.7rem] text-slate-400 mt-0.5">
                  By: <span className="font-semibold text-slate-600">{ev.actorName}</span> ({ev.actorType})
                </div>
              )}
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}
