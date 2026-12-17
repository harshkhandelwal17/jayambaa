import React from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Check, CheckCircle2, ClipboardList, Layers, Play, Printer } from 'lucide-react';
import { apiFetch, printPdfUrl } from '../../lib/api';
import { StatusBadge, StatusFlowGraphic } from '../../components/StatusBadge';
import { BottlePreview, CapSwatchPhoto } from '../../components/BottlePreview';

const CAP_HEX_MAP: Record<string, string> = {
  'dark blue': '#153E7E',
  'light blue': '#3B9AD9',
  'dark green': '#185A2A',
  'light green': '#49B649',
  purple: '#6D3B8E',
  black: '#1F2429',
  red: '#D92D20',
  orange: '#F58220',
  'golden yellow': '#EAAA08',
  white: '#F4F6F8',
};

function capHex(name?: string): string {
  if (!name) return '#287A38';
  return CAP_HEX_MAP[name.trim().toLowerCase()] || '#287A38';
}

interface ProductionJobRow {
  _id: string;
  orderNumber: string;
  revisionNumber: number;
  superseded: boolean;
  customerReference: string;
  priority: string;
  status: string;
  acknowledgedAt?: string;
  productionInstructions: string;
  items: Array<{
    lineId: string;
    productName: string;
    productImage?: string;
    capacityLabel: string;
    bodyColour: string;
    capRequired: boolean;
    capColourName?: string;
    targetQuantity: number;
    completedQuantity: number;
  }>;
}

interface ConsolidatedRow {
  productName: string;
  modelCode: string;
  capacityLabel: string;
  bodyColour: string;
  capTypeName: string;
  capColourName: string;
  accessoriesSummary: Record<string, number>;
  totalTargetQty: number;
  totalCompletedQty: number;
  orderRefs: Array<{ jobId: string; orderNumber: string; customerReference: string; qty: number }>;
}

export const ProductionOrdersPage: React.FC = () => {
  const queryClient = useQueryClient();
  const [tab, setTab] = React.useState<'orders' | 'consolidated'>('orders');
  const [jobFilter, setJobFilter] = React.useState<'ACTIVE' | 'ACK' | 'RUNNING' | 'COMPLETED'>('ACTIVE');

  const { data: jobsData, isLoading } = useQuery({
    queryKey: ['production-jobs'],
    queryFn: () => apiFetch<{ jobs: ProductionJobRow[] }>('/production/jobs'),
    refetchInterval: 30000,
  });

  const { data: consData } = useQuery({
    queryKey: ['production-consolidated'],
    queryFn: () => apiFetch<{ consolidated: ConsolidatedRow[] }>('/production/jobs/consolidated'),
    enabled: tab === 'consolidated',
  });

  const ackMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/production/jobs/${id}/acknowledge`, { method: 'POST' }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-jobs'] });
    },
  });

  const quickProgressMutation = useMutation({
    mutationFn: ({
      job,
      status,
    }: {
      job: ProductionJobRow;
      status: 'IN_PROGRESS' | 'COMPLETED';
    }) =>
      apiFetch(`/production/jobs/${job._id}/progress`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          itemProgress: job.items.map((i) => ({
            lineId: i.lineId,
            completedQuantity: status === 'COMPLETED' ? i.targetQuantity : i.completedQuantity,
          })),
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['production-jobs'] });
      queryClient.invalidateQueries({ queryKey: ['production-consolidated'] });
    },
  });

  const allJobs = jobsData?.jobs || [];
  const activeCount = allJobs.filter((j) => j.status !== 'COMPLETED').length;
  const ackCount = allJobs.filter((j) => !j.acknowledgedAt && j.status !== 'COMPLETED').length;
  const runningCount = allJobs.filter((j) => j.status === 'IN_PROGRESS' || j.status === 'PARTIAL').length;
  const completedCount = allJobs.filter((j) => j.status === 'COMPLETED').length;

  const filteredJobs = allJobs.filter((j) => {
    if (jobFilter === 'ACTIVE') return j.status !== 'COMPLETED';
    if (jobFilter === 'ACK') return !j.acknowledgedAt && j.status !== 'COMPLETED';
    if (jobFilter === 'RUNNING') return j.status === 'IN_PROGRESS' || j.status === 'PARTIAL';
    return j.status === 'COMPLETED';
  });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-bold text-[#17212B]">Production Schedule</h1>
        <div className="inline-flex rounded-xl border border-[#E4E7EC] bg-white p-1">
          <button
            type="button"
            onClick={() => setTab('orders')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 ${
              tab === 'orders' ? 'bg-[#287A38] text-white' : 'text-gray-700'
            }`}
          >
            <ClipboardList className="w-4 h-4" /> Released Orders
          </button>
          <button
            type="button"
            onClick={() => setTab('consolidated')}
            className={`min-h-[40px] px-3.5 rounded-lg text-xs sm:text-sm font-bold inline-flex items-center gap-1.5 ${
              tab === 'consolidated' ? 'bg-[#287A38] text-white' : 'text-gray-700'
            }`}
          >
            <Layers className="w-4 h-4" /> Consolidated Batch View
          </button>
        </div>
      </div>

      {(ackMutation.isError || quickProgressMutation.isError) && (
        <div className="px-4 py-2.5 rounded-xl bg-red-50 border border-red-200 text-xs font-bold text-red-700">
          {((ackMutation.error || quickProgressMutation.error) as Error).message}
        </div>
      )}

      {tab === 'orders' && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
          {[
            { key: 'ACTIVE', label: `Active Jobs (${activeCount})` },
            { key: 'ACK', label: `Needs Ack (${ackCount})` },
            { key: 'RUNNING', label: `In Progress (${runningCount})` },
            { key: 'COMPLETED', label: `Completed (${completedCount})` },
          ].map((f) => (
            <button
              key={f.key}
              type="button"
              onClick={() => setJobFilter(f.key as 'ACTIVE' | 'ACK' | 'RUNNING' | 'COMPLETED')}
              className={`min-h-[36px] px-3.5 rounded-full text-xs font-bold shrink-0 border transition-colors ${
                jobFilter === f.key
                  ? 'bg-[#287A38] text-white border-[#287A38]'
                  : 'bg-white text-[#17212B] border-[#E4E7EC] hover:border-[#287A38]'
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      )}

      {tab === 'orders' ? (
        isLoading ? (
          <div className="space-y-2.5">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="h-28 bg-white border border-[#E4E7EC] rounded-2xl animate-pulse" />
            ))}
          </div>
        ) : !filteredJobs.length ? (
          <div className="bg-white border border-[#E4E7EC] rounded-2xl p-8 text-center text-sm text-gray-600">
            {allJobs.length === 0
              ? 'No orders currently released to production.'
              : 'No jobs in this filter.'}
          </div>
        ) : (
          <div className="space-y-3">
            {filteredJobs.map((job) => {
              const totalTarget = job.items.reduce((s, i) => s + i.targetQuantity, 0);
              const totalDone = job.items.reduce((s, i) => s + i.completedQuantity, 0);
              const lead = job.items[0];
              const isDone = job.status === 'COMPLETED';
              const allJobs = jobsData?.jobs || [];
  const activeCount = allJobs.filter((j) => j.status !== 'COMPLETED').length;
  const ackCount = allJobs.filter((j) => !j.acknowledgedAt && j.status !== 'COMPLETED').length;
  const runningCount = allJobs.filter((j) => j.status === 'IN_PROGRESS' || j.status === 'PARTIAL').length;
  const completedCount = allJobs.filter((j) => j.status === 'COMPLETED').length;

  const filteredJobs = allJobs.filter((j) => {
    if (jobFilter === 'ACTIVE') return j.status !== 'COMPLETED';
    if (jobFilter === 'ACK') return !j.acknowledgedAt && j.status !== 'COMPLETED';
    if (jobFilter === 'RUNNING') return j.status === 'IN_PROGRESS' || j.status === 'PARTIAL';
    return j.status === 'COMPLETED';
  });

  return (
                <div
                  key={job._id}
                  className="bg-white border border-[#E4E7EC] hover:border-[#287A38]/40 rounded-2xl p-3.5 space-y-2.5 transition-colors"
                >
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                    <Link
                      to={`/production/orders/${job._id}`}
                      onMouseEnter={() =>
                        queryClient.prefetchQuery({
                          queryKey: ['production-job', job._id],
                          queryFn: () => apiFetch(`/production/jobs/${job._id}`),
                        })
                      }
                      className="flex items-center gap-3 min-w-0 flex-1"
                    >
                                    <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                        {lead && (
                          <BottlePreview
                            imageUrl={lead.productImage}
                            productName={lead.productName}
                            bodyColour={lead.bodyColour}
                            capColourHex={capHex(lead.capColourName)}
                            capRequired={lead.capRequired}
                          />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-base font-extrabold text-[#185A2A]">
                            {job.orderNumber} (R{job.revisionNumber})
                          </span>
                          <StatusBadge status={job.status} />
                          <StatusFlowGraphic status={job.status} />
                          {job.priority !== 'NORMAL' && (
                            <span className="px-2 py-0.5 rounded bg-red-50 text-red-700 text-xs font-bold">
                              {job.priority}
                            </span>
                          )}
                          {!job.acknowledgedAt && (
                            <span className="px-2 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-bold">
                              Ack Required
                            </span>
                          )}
                        </div>

                        <p className="text-xs text-gray-600 truncate">
                          Ref: <strong className="text-[#17212B]">{job.customerReference}</strong>
                        </p>

                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          {lead && (
                            <span className="inline-flex items-center gap-1.5 font-semibold text-[#17212B]">
                              {lead.capRequired && (
                                <CapSwatchPhoto
                                  name={lead.capColourName || 'Cap'}
                                  hex={capHex(lead.capColourName)}
                                  className="w-5 h-5"
                                />
                              )}
                              {lead.productName} · {lead.capacityLabel}
                              {lead.capRequired && lead.capColourName ? ` · ${lead.capColourName}` : ' · No Cap'}
                            </span>
                          )}
                          {job.items.length > 1 && (
                            <span className="px-1.5 py-0.5 rounded bg-gray-100 text-[10px] font-bold text-gray-700">
                              +{job.items.length - 1} items
                            </span>
                          )}
                          <span className="px-2 py-0.5 rounded-full bg-[#EDF5EF] text-[#185A2A] font-extrabold tabular-nums">
                            {totalDone.toLocaleString('en-IN')} / {totalTarget.toLocaleString('en-IN')} pcs
                          </span>
                        </div>

                        <div className="w-full max-w-xs h-1.5 rounded-full bg-gray-100 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-[#287A38] transition-all"
                            style={{ width: `${totalTarget > 0 ? Math.min(100, Math.round((totalDone / totalTarget) * 100)) : 0}%` }}
                          />
                        </div>
                      </div>
                    </Link>

                    {/* 1-Tap Factory Floor Controls */}
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      {!job.acknowledgedAt && !job.superseded && (
                        <button
                          type="button"
                          disabled={ackMutation.isPending}
                          onClick={() => ackMutation.mutate(job._id)}
                          className="min-h-[38px] px-3 rounded-lg bg-[#F58220] hover:bg-[#df7214] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" /> Acknowledge
                        </button>
                      )}

                      {(job.status === 'RELEASED' || job.status === 'ACKNOWLEDGED') && !job.superseded && (
                        <button
                          type="button"
                          disabled={quickProgressMutation.isPending}
                          onClick={() => quickProgressMutation.mutate({ job, status: 'IN_PROGRESS' })}
                          className="min-h-[38px] px-3 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Play className="w-3.5 h-3.5" /> Start
                        </button>
                      )}

                      {!isDone && !job.superseded && (
                        <button
                          type="button"
                          disabled={quickProgressMutation.isPending}
                          onClick={() => quickProgressMutation.mutate({ job, status: 'COMPLETED' })}
                          className="min-h-[38px] px-3 rounded-lg bg-[#287A38] hover:bg-[#185A2A] text-white text-xs font-bold inline-flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Complete
                        </button>
                      )}

                      <button
                        type="button"
                        onClick={() => printPdfUrl(`/api/v1/production/jobs/${job._id}/pdf`)}
                        className="min-h-[38px] px-2.5 rounded-lg border border-[#E4E7EC] text-xs font-semibold inline-flex items-center gap-1 hover:bg-gray-50"
                      >
                        <Printer className="w-3.5 h-3.5" /> Print
                      </button>

                      <Link
                        to={`/production/orders/${job._id}`}
                        className="min-h-[38px] px-3.5 rounded-lg bg-[#287A38]/10 text-[#185A2A] text-xs font-bold inline-flex items-center hover:bg-[#287A38]/20"
                      >
                        Open Job
                      </Link>
                    </div>
                  </div>

                  {job.productionInstructions && (
                    <p className="text-xs bg-amber-50 border border-amber-200 text-amber-900 px-3 py-1.5 rounded-xl font-medium">
                      Note: {job.productionInstructions}
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {(consData?.consolidated || []).map((g, idx) => (
            <div key={idx} className="bg-white border border-[#E4E7EC] rounded-2xl p-3.5 flex items-center gap-3">
                            <div className="w-16 h-16 sm:w-20 sm:h-20 rounded-xl overflow-hidden border border-[#E4E7EC] bg-[#EEF1F5] shrink-0">
                <BottlePreview
                  productName={g.productName}
                  bodyColour={g.bodyColour}
                  capColourHex={capHex(g.capColourName)}
                  capRequired={g.capColourName !== 'Without Cap'}
                />
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold text-[#17212B] truncate">
                      {g.productName} · {g.capacityLabel}
                    </h3>
                    <p className="text-xs text-gray-600 flex items-center gap-1.5 mt-0.5">
                      <span>{g.bodyColour}</span>
                      <span>·</span>
                      {g.capColourName !== 'Without Cap' && (
                        <CapSwatchPhoto name={g.capColourName} hex={capHex(g.capColourName)} className="w-5 h-5" />
                      )}
                      <strong>{g.capColourName}</strong>
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="text-base font-extrabold text-[#185A2A] tabular-nums">
                      {g.totalTargetQty.toLocaleString('en-IN')} pcs
                    </span>
                    <span className="block text-[11px] text-gray-500 tabular-nums">
                      Done: {g.totalCompletedQty.toLocaleString('en-IN')}
                    </span>
                  </div>
                </div>
                <div className="w-full h-1.5 rounded-full bg-gray-100 overflow-hidden">
                  <div
                    className="h-full rounded-full bg-[#287A38]"
                    style={{
                      width: `${g.totalTargetQty > 0 ? Math.min(100, Math.round((g.totalCompletedQty / g.totalTargetQty) * 100)) : 0}%`,
                    }}
                  />
                </div>
                <div className="flex flex-wrap gap-1">
                  {g.orderRefs.map((ref) => (
                    <Link
                      key={ref.jobId}
                      to={`/production/orders/${ref.jobId}`}
                      className="px-2 py-0.5 rounded bg-[#EDF5EF] text-[#185A2A] text-[11px] font-bold"
                    >
                      {ref.orderNumber} ({ref.qty})
                    </Link>
                  ))}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
