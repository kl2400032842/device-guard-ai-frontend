"use client";

import { CalendarClock, LineChart, Radar, Target } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { AccuracyChart, HeatmapChart, RiskChart } from "@/components/charts";
import { MetricCard } from "@/components/metric-card";
import { PageIntro } from "@/components/sections/common";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { api } from "@/services/api";
import { ErrorState, LoadingState } from "@/components/state-panels";

export default function AnalyticsPage() {
  const { data, isLoading, isError } = useQuery({ queryKey: ["analytics"], queryFn: api.getAnalytics });
  if (isLoading) return <LoadingState label="Loading predictive analytics..." />;
  if (isError || !data) return <ErrorState />;

  return (
    <>
      <PageIntro eyebrow="Prediction lab" title="Predictive analytics" description="Track failure timelines, heatmaps, trends, and model accuracy across the fleet." />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <MetricCard title="Failure Timeline" value="14 days" delta="Critical prediction window" icon={CalendarClock} tone="amber" />
        <MetricCard title="Prediction Trends" value="+11%" delta="Risk concentration week over week" icon={LineChart} tone="blue" />
        <MetricCard title="Accuracy Charts" value="93.4%" delta="Rolling model precision" icon={Target} tone="teal" />
        <MetricCard title="Risk Heatmap" value="5 groups" delta="By platform domain" icon={Radar} tone="red" />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[1.2fr_0.8fr]">
        <RiskChart data={data.riskTrend} title="Prediction Trends" />
        <HeatmapChart data={data.heatmap} />
      </div>
      <div className="mt-4 grid gap-4 xl:grid-cols-[0.9fr_1.1fr]">
        <AccuracyChart data={data.riskTrend} />
        <Card>
            <CardHeader><CardTitle>Failure Timeline</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {data.riskTrend.map((item, index) => (
              <div key={`${item.name}-${index}`} className="flex gap-3 rounded-md border border-white/10 bg-white/[0.035] p-3">
                <span className="flex size-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-xs text-primary">{index + 1}</span>
                <p className="text-sm text-muted-foreground">{item.name}: predicted risk {item.predicted}%, observed probability {item.actual}%, confidence {item.accuracy}%.</p>
              </div>
            ))}
            {!data.riskTrend.length && <p className="text-sm text-muted-foreground">No prediction timeline available yet.</p>}
          </CardContent>
        </Card>
      </div>
    </>
  );
}
