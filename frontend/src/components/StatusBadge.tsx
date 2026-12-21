import React from 'react';

const STATUS_MAP: Record<string, { label: string; cls: string }> = {
  RECEIVED: { label: 'Received', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  UNDER_REVIEW: { label: 'Under Review', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  CONFIRMED: { label: 'Confirmed', cls: 'bg-emerald-50 text-emerald-800 border-emerald-200' },
  RELEASED_TO_PRODUCTION: { label: 'Released to Production', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  IN_PRODUCTION: { label: 'In Production', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  READY: { label: 'Ready', cls: 'bg-teal-50 text-teal-800 border-teal-200' },
  COMPLETED: { label: 'Completed', cls: 'bg-green-100 text-green-900 border-green-300' },
  CANCELLED: { label: 'Cancelled', cls: 'bg-red-50 text-red-700 border-red-200' },
  RELEASED: { label: 'New Job', cls: 'bg-purple-50 text-purple-800 border-purple-200' },
  ACKNOWLEDGED: { label: 'Acknowledged', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  IN_PROGRESS: { label: 'In Progress', cls: 'bg-orange-50 text-orange-800 border-orange-200' },
  PARTIAL: { label: 'Partial', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  SUPERSEDED: { label: 'Superseded', cls: 'bg-red-100 text-red-800 border-red-300' },
};

export const StatusBadge: React.FC<{ status: string }> = ({ status }) => {
  const entry = STATUS_MAP[status] || { label: status, cls: 'bg-gray-100 text-gray-700 border-gray-200' };
  return (
    <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-semibold border ${entry.cls}`}>
      {entry.label}
    </span>
  );
};

const FLOW_STAGES = [
  { key: 'RECEIVED', label: 'New' },
  { key: 'CONFIRMED', label: 'Confirmed' },
  { key: 'RELEASED_TO_PRODUCTION', label: 'Plant' },
  { key: 'IN_PRODUCTION', label: 'Making' },
  { key: 'COMPLETED', label: 'Done' },
];

function getFlowStepIndex(status: string): number {
  if (status === 'RECEIVED' || status === 'UNDER_REVIEW') return 0;
  if (status === 'CONFIRMED') return 1;
  if (status === 'RELEASED_TO_PRODUCTION' || status === 'RELEASED' || status === 'ACKNOWLEDGED') return 2;
  if (status === 'IN_PRODUCTION' || status === 'IN_PROGRESS' || status === 'PARTIAL' || status === 'READY') return 3;
  if (status === 'COMPLETED') return 4;
  return -1;
}

export const StatusFlowGraphic: React.FC<{ status: string; showLabels?: boolean }> = ({
  status,
  showLabels = false,
}) => {
  if (status === 'CANCELLED' || status === 'SUPERSEDED') {
    return (
      <div className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-red-50 border border-red-200 text-[10px] font-bold text-red-700">
        <span className="w-2 h-2 rounded-full bg-red-600" />
        {status === 'CANCELLED' ? 'Cancelled' : 'Superseded'}
      </div>
    );
  }

  const activeIdx = getFlowStepIndex(status);

  return (
    <div className="flex flex-wrap items-center gap-x-1 gap-y-1 max-w-full" aria-label={`Status progress ${status}`}>
      {FLOW_STAGES.map((stage, idx) => {
        const done = activeIdx > idx;
        const current = activeIdx === idx;
        return (
          <React.Fragment key={stage.key}>
            <div className="flex items-center gap-1">
              <span
                title={stage.label}
                className={`w-2.5 h-2.5 rounded-full transition-all ${
                  done
                    ? 'bg-[#287A38]'
                    : current
                    ? 'bg-[#F58220] ring-2 ring-[#F58220]/30'
                    : 'bg-gray-200'
                }`}
              />
              {showLabels && (
                <span
                  className={`text-[10px] font-bold ${
                    done ? 'text-[#185A2A]' : current ? 'text-[#C45E08]' : 'text-gray-400'
                  }`}
                >
                  {stage.label}
                </span>
              )}
            </div>
            {idx < FLOW_STAGES.length - 1 && (
              <span className={`h-0.5 ${showLabels ? 'w-4 sm:w-6' : 'w-3'} rounded-full ${done ? 'bg-[#287A38]' : 'bg-gray-200'}`} />
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
};
