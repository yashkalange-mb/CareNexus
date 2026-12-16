import { Link } from 'react-router';
import { StatusBadge } from '@/components/common/status-badge';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { formatPlainDate } from '@/lib/format';
import type { CarePlanSummary } from '@/types/care-plans';
import { PlanProgress } from './progress-bar';

export const planStatusBadge = (s: CarePlanSummary['status']) =>
  s === 'DRAFT'
    ? 'PENDING'
    : s === 'ON_HOLD'
      ? 'WITHDRAWN'
      : s === 'COMPLETED'
        ? 'ACCEPTED'
        : s === 'REVOKED'
          ? 'CANCELLED'
          : 'ACTIVE';

export function CarePlanCards({
  plans,
  linkBase,
  showPatient,
}: {
  plans: CarePlanSummary[];
  linkBase: string;
  showPatient?: boolean;
}) {
  return (
    <div className="grid gap-4 md:grid-cols-2">
      {plans.map((p) => (
        <Card key={p.id}>
          <CardHeader>
            <div className="flex items-start justify-between gap-2">
              <CardTitle className="text-base">
                <Link to={`${linkBase}/${p.id}`} className="text-primary hover:underline">
                  {p.title}
                </Link>
              </CardTitle>
              <StatusBadge status={planStatusBadge(p.status)} />
            </div>
            <CardDescription>
              {showPatient && `${p.patientName} · `}
              {p.periodStart || p.periodEnd
                ? `${formatPlainDate(p.periodStart)} – ${formatPlainDate(p.periodEnd)}`
                : 'Ongoing'}
            </CardDescription>
          </CardHeader>
          <CardContent>
            <PlanProgress completed={p.progress.completed} total={p.progress.total} />
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
